#!/usr/bin/env node

function parseArgs(argv) {
  const args = {
    apiUrl: "",
    webUrl: "",
    expectedVersion: "",
    bypassToken: process.env.VERCEL_PROTECTION_BYPASS ?? "",
    requireDb: true,
    requireApiParity: true,
    timeoutMs: 10_000,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--api-url" && argv[i + 1]) {
      args.apiUrl = argv[i + 1];
      i += 1;
    } else if (arg === "--web-url" && argv[i + 1]) {
      args.webUrl = argv[i + 1];
      i += 1;
    } else if (arg === "--expected-version" && argv[i + 1]) {
      args.expectedVersion = argv[i + 1];
      i += 1;
    } else if (arg === "--bypass-token" && argv[i + 1]) {
      args.bypassToken = argv[i + 1];
      i += 1;
    } else if (arg === "--no-require-db") {
      args.requireDb = false;
    } else if (arg === "--skip-api-parity") {
      args.requireApiParity = false;
    } else if (arg === "--timeout-ms" && argv[i + 1]) {
      args.timeoutMs = Number.parseInt(argv[i + 1], 10);
      i += 1;
    }
  }
  return args;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildUrl(base, path) {
  return new URL(path, base.endsWith("/") ? base : `${base}/`).href;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.apiUrl && !args.webUrl) {
    console.error(
      "Usage: smoke-test.mjs [--api-url <url>] [--web-url <url>] [--expected-version <vX.Y.Z>] [--no-require-db] [--skip-api-parity]",
    );
    process.exit(1);
  }

  const checks = [];
  let failed = false;

  async function runCheck(name, fn) {
    const start = performance.now();
    try {
      const detail = await fn();
      checks.push({
        name,
        ok: true,
        durationMs: Math.round(performance.now() - start),
        ...(detail ? { detail } : {}),
      });
    } catch (error) {
      failed = true;
      checks.push({
        name,
        ok: false,
        durationMs: Math.round(performance.now() - start),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  const webHeaders = args.bypassToken ? { "x-vercel-protection-bypass": args.bypassToken } : {};

  // 1. Direct API checks (when --api-url is provided)
  if (args.apiUrl) {
    await runCheck("api.healthz", async () => {
      const res = await fetchWithTimeout(buildUrl(args.apiUrl, "/healthz"), {}, args.timeoutMs);
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const body = await res.json();
      assert(body.status === "ok", `Unexpected body: ${JSON.stringify(body)}`);
      assert(Boolean(res.headers.get("x-request-id")), "Missing X-Request-Id header");
      const serviceVersion = res.headers.get("x-service-version") ?? "";
      if (args.expectedVersion) {
        assert(
          serviceVersion === args.expectedVersion,
          `API version mismatch: expected ${args.expectedVersion}, got ${serviceVersion}`,
        );
      }
      return { serviceVersion };
    });

    await runCheck("api.readyz", async () => {
      const res = await fetchWithTimeout(buildUrl(args.apiUrl, "/readyz"), {}, args.timeoutMs);
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const body = await res.json();
      const expectedDb = args.requireDb ? "connected" : "disabled";
      assert(
        body.status === "ready" && body.database === expectedDb,
        `Expected ready/${expectedDb}, got ${JSON.stringify(body)}`,
      );
      return body;
    });

    await runCheck("api.public.status", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.apiUrl, "/api/v1/public/status"),
        {},
        args.timeoutMs,
      );
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const body = await res.json();
      assert(
        body?.data?.service === "psyduck-api" && body?.data?.status === "ok",
        `Unexpected status payload: ${JSON.stringify(body)}`,
      );
      return { serviceVersion: res.headers.get("x-service-version") };
    });

    await runCheck("api.public.openapi", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.apiUrl, "/api/v1/public/openapi.json"),
        {},
        args.timeoutMs,
      );
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      const doc = await res.json();
      assert(doc.openapi === "3.1.0", `Unexpected OpenAPI version: ${doc.openapi}`);
      const adminPaths = Object.keys(doc.paths ?? {}).filter((p) => p.includes("/admin"));
      assert(adminPaths.length === 0, `Admin routes leaked into OpenAPI: ${adminPaths.join(", ")}`);
      return { pathCount: Object.keys(doc.paths ?? {}).length, infoVersion: doc.info?.version };
    });

    await runCheck("api.admin.auth-boundary", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.apiUrl, "/api/v1/admin/dashboard"),
        {},
        args.timeoutMs,
      );
      const expectedStatus = args.requireDb ? 401 : 503;
      assert(
        res.status === expectedStatus,
        `Expected ${expectedStatus} for unauthenticated admin API (requireDb=${args.requireDb}), got ${res.status}`,
      );
      return { status: res.status };
    });

    await runCheck("api.not-found-envelope", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.apiUrl, "/api/v1/public/non-existent-smoke-route"),
        {},
        args.timeoutMs,
      );
      assert(res.status === 404, `Expected 404, got ${res.status}`);
      const body = await res.json();
      assert(body?.error?.code === "NOT_FOUND", `Unexpected error code: ${JSON.stringify(body)}`);
      return { code: body.error.code };
    });
  }

  // 2. Web checks (and optional Web->API parity check when API is also updated)
  if (args.webUrl) {
    let observedWebRelease = "";
    const publicRoutes = ["/", "/about", "/projects", "/blog", "/resume", "/contact"];
    for (const route of publicRoutes) {
      await runCheck(`web.route:${route}`, async () => {
        const res = await fetchWithTimeout(
          buildUrl(args.webUrl, route),
          { headers: webHeaders },
          args.timeoutMs,
        );
        assert(res.status === 200, `Expected 200 on ${route}, got ${res.status}`);
        const html = await res.text();
        assert(html.includes("<h1"), `Missing <h1> heading on ${route}`);
        const appRelease = res.headers.get("x-app-release") ?? "";
        if (!observedWebRelease && appRelease) {
          observedWebRelease = appRelease;
        }
        if (args.expectedVersion) {
          assert(
            appRelease === args.expectedVersion,
            `Web release mismatch on ${route}: expected ${args.expectedVersion}, got ${appRelease}`,
          );
        }
        return { appRelease };
      });
    }

    await runCheck("web.detail-404", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.webUrl, "/projects/non-existent-smoke-case"),
        { headers: webHeaders },
        args.timeoutMs,
      );
      assert(res.status === 404, `Expected 404 on missing project slug, got ${res.status}`);
      return { status: res.status };
    });

    await runCheck("web.sitemap", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.webUrl, "/sitemap.xml"),
        { headers: webHeaders },
        args.timeoutMs,
      );
      assert(res.status === 200, `Expected 200 on /sitemap.xml, got ${res.status}`);
      const xml = await res.text();
      assert(xml.includes("<urlset"), "Sitemap response missing <urlset>");
      return { bytes: xml.length };
    });

    await runCheck("web.robots", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.webUrl, "/robots.txt"),
        { headers: webHeaders },
        args.timeoutMs,
      );
      assert(res.status === 200, `Expected 200 on /robots.txt, got ${res.status}`);
      const text = await res.text();
      assert(/user-agent/iu.test(text), "robots.txt missing User-Agent directive");
      return { bytes: text.length };
    });

    await runCheck("web.admin.boundary", async () => {
      const res = await fetchWithTimeout(
        buildUrl(args.webUrl, "/admin"),
        { headers: webHeaders, redirect: "manual" },
        args.timeoutMs,
      );
      const location = res.headers.get("location") ?? "";
      assert(
        !location.includes("vercel.com/sso-api"),
        "Blocked by Vercel Deployment Protection (SSO redirect); configure VERCEL_PROTECTION_BYPASS secret.",
      );
      assert(
        res.status === 307 || res.status === 302 || res.status === 200,
        `Unexpected status on /admin: ${res.status}`,
      );
      const cacheControl = res.headers.get("cache-control") ?? "";
      const robotsTag = res.headers.get("x-robots-tag") ?? "";
      assert(cacheControl.includes("no-store"), `Missing no-store on /admin: ${cacheControl}`);
      assert(robotsTag.includes("noindex"), `Missing noindex on /admin: ${robotsTag}`);
      return { status: res.status, location: location || null };
    });

    if (args.requireApiParity) {
      await runCheck("web.proxy.version-parity", async () => {
        const res = await fetchWithTimeout(
          buildUrl(args.webUrl, "/api/v1/public/status"),
          { headers: webHeaders },
          args.timeoutMs,
        );
        assert(res.status === 200, `Expected 200 on proxied API status, got ${res.status}`);
        const body = await res.json();
        assert(
          body?.data?.service === "psyduck-api" && body?.data?.status === "ok",
          `Unexpected proxied API payload: ${JSON.stringify(body)}`,
        );
        const apiVersion = res.headers.get("x-service-version") ?? "";
        const webRelease = observedWebRelease;
        assert(Boolean(apiVersion), "Missing X-Service-Version header from proxied API");
        assert(Boolean(webRelease), "Missing X-App-Release header from Web application");
        assert(
          apiVersion === webRelease,
          `Web/API release version drift detected: web=${webRelease}, api=${apiVersion}`,
        );
        if (args.expectedVersion) {
          assert(
            apiVersion === args.expectedVersion,
            `Proxied API version mismatch: expected ${args.expectedVersion}, got ${apiVersion}`,
          );
        }
        return { apiVersion, webRelease };
      });
    }
  }

  const summary = {
    ok: !failed,
    expectedVersion: args.expectedVersion || null,
    apiUrl: args.apiUrl || null,
    webUrl: args.webUrl || null,
    passed: checks.filter((c) => c.ok).length,
    total: checks.length,
    checks,
  };

  console.info(JSON.stringify(summary, null, 2));
  if (failed) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(
    "Smoke test runner crashed:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
