import type { NextConfig } from "next";

const configuredOrigin = process.env.API_ORIGIN ?? "http://127.0.0.1:4000";
const upstream = URL.canParse(configuredOrigin) ? new URL(configuredOrigin) : null;
const deploymentEnv = process.env.DEPLOYMENT_ENV;
const appReleaseVersion = (process.env.APP_RELEASE_VERSION ?? "dev").trim();

const devHostnames = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

if (
  !upstream ||
  (upstream.protocol !== "http:" && upstream.protocol !== "https:") ||
  upstream.href !== `${upstream.origin}/`
) {
  throw new Error(
    "API_ORIGIN must be an HTTP(S) origin without credentials, path, query, or fragment.",
  );
}

if (deploymentEnv === "production") {
  const host = upstream.hostname.toLowerCase();
  if (
    upstream.protocol !== "https:" ||
    devHostnames.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".localhost")
  ) {
    throw new Error(
      "API_ORIGIN must be a non-localhost HTTPS origin when DEPLOYMENT_ENV=production.",
    );
  }
  if (!appReleaseVersion || /(?:^|[-.])dev(?:$|[-.])/iu.test(appReleaseVersion)) {
    throw new Error(
      "APP_RELEASE_VERSION must be set to a formal release tag when DEPLOYMENT_ENV=production.",
    );
  }
}

const apiOrigin = upstream.origin;
const proxyPaths = ["/api/auth/:path*", "/api/v1/public/:path*", "/api/v1/admin/:path*"];

const nextConfig: NextConfig = {
  async rewrites() {
    return proxyPaths.map((source) => ({
      source,
      destination: `${apiOrigin}${source}`,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-App-Release", value: appReleaseVersion || "dev" }],
      },
      ...proxyPaths.map((source) => ({
        source,
        headers: [{ key: "X-Vercel-Enable-Rewrite-Caching", value: "0" }],
      })),
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
