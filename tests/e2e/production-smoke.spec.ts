import { expect, test } from "@playwright/test";

const statusPath = "/api/v1/public/status";
const apiStatus = { data: { service: "psyduck-api", status: "ok" } };

function apiUrl(path: string) {
  return new URL(path, process.env.PSYDUCK_E2E_API_ORIGIN).href;
}

function webUrl(path: string) {
  return new URL(path, `http://127.0.0.1:${process.env.PSYDUCK_E2E_WEB_PORT}`).href;
}

test("compiled API serves health, readiness, and same-origin proxied status", async ({
  request,
}) => {
  const health = await request.get(apiUrl("/healthz"));
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });

  const readiness = await request.get(apiUrl("/readyz"));
  expect(readiness.status()).toBe(200);
  expect(await readiness.json()).toEqual({ status: "ready", database: "disabled" });

  const [directStatus, proxiedStatus] = await Promise.all([
    request.get(apiUrl(statusPath)),
    request.get(webUrl(statusPath)),
  ]);
  expect(directStatus.status()).toBe(200);
  expect(await directStatus.json()).toEqual(apiStatus);
  expect(proxiedStatus.status()).toBe(200);
  expect(proxiedStatus.headers()["cache-control"]).toContain("no-store");
  expect(await proxiedStatus.json()).toEqual(apiStatus);
});

test("all primary public routes render cleanly with dark/light toggle and no overflow", async ({
  page,
}) => {
  const routes = ["/", "/about", "/projects", "/blog", "/resume", "/contact"];
  for (const route of routes) {
    const response = await page.goto(webUrl(route));
    expect(response?.status(), `Expected 200 on ${route}`).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `Unexpected horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
  }

  // Verify dark/light theme switch updates document theme and persists across reload.
  await page.goto(webUrl("/"));
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "切换到浅色主题" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("unknown Web, detail slug, and API routes return 404", async ({ request }) => {
  const missingApi = "/api/v1/public/unknown-smoke-route";
  const [web, missingProject, missingPost, api, proxiedApi] = await Promise.all([
    request.get(webUrl("/unknown-smoke-route")),
    request.get(webUrl("/projects/non-existent-case")),
    request.get(webUrl("/blog/non-existent-article")),
    request.get(apiUrl(missingApi)),
    request.get(webUrl(missingApi)),
  ]);

  expect(web.status()).toBe(404);
  expect(missingProject.status()).toBe(404);
  expect(missingPost.status()).toBe(404);
  expect(api.status()).toBe(404);
  expect(proxiedApi.status()).toBe(404);

  const [apiBody, proxiedBody] = await Promise.all([api.json(), proxiedApi.json()]);
  expect(apiBody).toMatchObject({ error: { code: "NOT_FOUND" } });
  expect(proxiedBody).toMatchObject({ error: { code: "NOT_FOUND" } });
  expect(api.headers()["x-request-id"]).toBe(apiBody.error.requestId);
  expect(proxiedApi.headers()["x-request-id"]).toBe(proxiedBody.error.requestId);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("server-rendered homepage and primary navigation links remain usable", async ({ page }) => {
    const response = await page.goto(webUrl("/"));
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toBeVisible();

    const projectsLink = page.getByRole("link", { name: "浏览精选案例" });
    await expect(projectsLink).toBeVisible();
    await projectsLink.click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.locator("h1")).toBeVisible();
  });
});
