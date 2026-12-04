import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

type Rewrite = { source: string; destination: string };
type RoutesManifest = {
  rewrites: Rewrite[] | { beforeFiles: Rewrite[]; afterFiles: Rewrite[]; fallback: Rewrite[] };
};

function getBuildApiOrigin() {
  const manifestPath = "apps/web/.next/routes-manifest.json";
  let manifest: RoutesManifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as RoutesManifest;
  } catch (cause) {
    throw new Error(`Run pnpm build before pnpm test:e2e. Cannot read ${manifestPath}.`, { cause });
  }

  const rewrites = Array.isArray(manifest.rewrites)
    ? manifest.rewrites
    : [
        ...manifest.rewrites.beforeFiles,
        ...manifest.rewrites.afterFiles,
        ...manifest.rewrites.fallback,
      ];
  const publicRoute = "/api/v1/public/:path*";
  const rewrite = rewrites.find(({ source }) => source === publicRoute);
  if (!rewrite) {
    throw new Error(`The production build is missing the ${publicRoute} rewrite.`);
  }

  const destination = new URL(rewrite.destination);
  if (
    destination.protocol !== "http:" ||
    destination.hostname !== "127.0.0.1" ||
    !destination.port ||
    destination.username ||
    destination.password ||
    destination.pathname !== publicRoute ||
    destination.search ||
    destination.hash
  ) {
    throw new Error(
      "Build with API_ORIGIN=http://127.0.0.1:<unused-port> before running smoke tests.",
    );
  }

  return destination;
}

const api = getBuildApiOrigin();
process.env.PSYDUCK_E2E_API_ORIGIN = api.origin;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: [["line"], ["html", { open: "never" }]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      name: "Hono",
      command: "env -u DATABASE_URL node apps/api/dist/index.js",
      url: new URL("/healthz", api).href,
      reuseExistingServer: false,
      timeout: 30_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      env: { API_HOST: api.hostname, API_PORT: api.port },
    },
    {
      name: "Next.js",
      command: "pnpm exec next start --hostname 127.0.0.1 --port 0",
      cwd: "apps/web",
      wait: { stdout: /Local:\s+http:\/\/127\.0\.0\.1:(?<psyduck_e2e_web_port>\d+)\b/ },
      timeout: 30_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      env: { API_ORIGIN: api.origin, NEXT_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0" },
    },
  ],
});
