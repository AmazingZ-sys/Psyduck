import { expect, test } from "@playwright/test";

const PUBLIC_WEB_URL = process.env.PSYDUCK_E2E_PUBLIC_WEB_URL;
const SCREENSHOT_DIR = process.env.PSYDUCK_E2E_STAGE5_SCREENSHOT_DIR;

function webUrl(path: string): string {
  if (!PUBLIC_WEB_URL) {
    throw new Error("PSYDUCK_E2E_PUBLIC_WEB_URL is not configured");
  }
  return new URL(path, PUBLIC_WEB_URL).href;
}

test.describe("Stage 5: Three.js + R3F + Drei + GSAP ScrollTrigger 3D interactions", () => {
  test.skip(!PUBLIC_WEB_URL, "Requires live Stage 5 E2E server");

  test("desktop 1440px: lazy-loads 3D scene, synchronizes GSAP ScrollTrigger pin/beats, caps DPR <= 1.5, and cleans up on navigation", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await page.goto(webUrl("/"));
    expect(res?.status()).toBe(200);

    // Hero text is visible before scrolling into 3D section
    await expect(page.getByRole("heading", { level: 1, name: "Lin Chen" })).toBeVisible();

    // Scroll to the 3D Device Story section to trigger lazy import + WebGL mount
    const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
    await showcase.scrollIntoViewIfNeeded();

    await expect(showcase).toHaveAttribute("data-showcase-mode", "webgl-3d", { timeout: 15_000 });
    await expect(showcase).toHaveAttribute("data-canvas-ready", "true", { timeout: 15_000 });

    const canvas = showcase.locator("canvas");
    await expect(canvas).toBeVisible();

    // Verify DPR optimization (canvas backing store / CSS width <= 1.55)
    const dprRatio = await canvas.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      const rect = c.getBoundingClientRect();
      return rect.width > 0 ? c.width / rect.width : 0;
    });
    expect(dprRatio).toBeGreaterThan(0.5);
    expect(dprRatio).toBeLessThanOrEqual(1.55);

    // Locate GSAP ScrollTrigger pin spacer and verify scroll-synchronized progression across beats
    const pinBounds = await page.evaluate(() => {
      const spacer = document.querySelector(".pin-spacer") as HTMLElement | null;
      if (!spacer) return null;
      const rect = spacer.getBoundingClientRect();
      return {
        top: rect.top + window.scrollY,
        height: spacer.offsetHeight,
      };
    });
    expect(pinBounds).not.toBeNull();
    expect(pinBounds!.height).toBeGreaterThan(1500);

    const startY = Math.max(0, pinBounds!.top - 72);
    const travel = Math.max(800, pinBounds!.height - 900);

    const beats = [
      { name: "stage5-beat1-closed", ratio: 0.06, expectedChapter: "01 / 04" },
      { name: "stage5-beat2-open", ratio: 0.36, expectedChapter: "02 / 04" },
      { name: "stage5-beat3-arch", ratio: 0.56, expectedChapter: "02 / 04" },
      { name: "stage5-beat4-phone", ratio: 0.78, expectedChapter: "03 / 04" },
      { name: "stage5-beat5-dual", ratio: 0.96, expectedChapter: "04 / 04" },
    ];

    for (const beat of beats) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(startY + travel * beat.ratio));
      // Allow GSAP scrub (0.65s) + R3F frame render to settle cleanly
      await page.waitForTimeout(850);
      await expect(showcase).toContainText(beat.expectedChapter);
      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${beat.name}.png`, fullPage: false });
      }
    }

    // Scroll cleanly past the pin into Featured Projects & verify GSAP card stagger completes
    await page.locator("#featured-projects").scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const firstCardOpacity = await page
      .locator("#featured-projects [data-gsap-card]")
      .first()
      .evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity));
    expect(firstCardOpacity).toBeGreaterThan(0.95);

    // Verify desktop zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Navigate away -> verify GSAP page transition + clean ScrollTrigger / WebGL teardown
    await page.getByRole("navigation", { name: "主导航" }).locator('a[href="/projects"]').click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    await expect(page.locator("canvas")).toHaveCount(0);

    // Navigate back to homepage -> verify clean re-mount with single pin-spacer and zero errors
    await page.getByRole("navigation", { name: "主导航" }).locator('a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await showcase.scrollIntoViewIfNeeded();
    await expect(showcase).toHaveAttribute("data-canvas-ready", "true", { timeout: 15_000 });
    await expect(page.locator(".pin-spacer")).toHaveCount(1);

    expect(consoleErrors).toEqual([]);
  });

  test("tablet 768px & mobile 390px: never mount WebGL canvas, zero pin traps, zero horizontal overflow", async ({
    page,
  }) => {
    const viewports = [
      { label: "tablet", width: 768, height: 1024, shot: "stage5-tablet-768.png" },
      { label: "mobile", width: 390, height: 844, shot: "stage5-mobile-390.png" },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(webUrl("/"));

      const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
      await showcase.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);

      await expect(showcase).toHaveAttribute("data-showcase-mode", "static-fallback");
      await expect(page.locator("canvas")).toHaveCount(0);
      await expect(page.locator(".pin-spacer")).toHaveCount(0);

      // Interactive chapter tabs still switch smoothly on tablet/mobile
      await showcase.getByRole("tab").nth(2).click();
      await expect(showcase).toContainText("03 / 04");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `Overflow on ${vp.label}`).toBeLessThanOrEqual(1);

      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${vp.shot}`, fullPage: false });
      }
    }
  });

  test("prefers-reduced-motion: disables 3D canvas & GSAP scroll pinning while keeping full content readable", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(webUrl("/"));

    const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
    await showcase.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);

    await expect(showcase).toHaveAttribute("data-showcase-mode", "static-fallback");
    await expect(showcase).toContainText("REDUCED MOTION PREVIEW");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();
  });

  test("WebGL unavailable fallback: gracefully displays static studio showcase without crashing", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = (() =>
        null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(webUrl("/"));

    const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
    await showcase.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);

    await expect(showcase).toHaveAttribute("data-showcase-mode", "static-fallback");
    await expect(showcase).toContainText("WEBGL FALLBACK PREVIEW");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator(".pin-spacer")).toHaveCount(0);
    await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
