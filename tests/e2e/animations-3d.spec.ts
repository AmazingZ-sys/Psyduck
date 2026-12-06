import { expect, test } from "@playwright/test";

const PUBLIC_WEB_URL = process.env.PSYDUCK_E2E_PUBLIC_WEB_URL;
const SCREENSHOT_DIR = process.env.PSYDUCK_E2E_STAGE5_SCREENSHOT_DIR;

function webUrl(path: string): string {
  if (!PUBLIC_WEB_URL) {
    throw new Error("PSYDUCK_E2E_PUBLIC_WEB_URL is not configured");
  }
  return new URL(path, PUBLIC_WEB_URL).href;
}

test.describe("Stage 5: Device-aware Three.js + R3F + GSAP ScrollTrigger 3D showcase", () => {
  test.skip(!PUBLIC_WEB_URL, "Requires live Stage 5 E2E server");

  test("desktop 1440px: lazy-loads laptop-only 3D scene, synchronizes sticky scroll slides, caps DPR <= 1.5, and cleans up on navigation", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    const res = await page.goto(webUrl("/"));
    expect(res?.status()).toBe(200);

    // Scroll to the 3D showcase section to trigger lazy import + WebGL mount
    const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
    await showcase.scrollIntoViewIfNeeded();

    await expect(showcase).toHaveAttribute("data-showcase-mode", "webgl-3d", { timeout: 15_000 });
    await expect(showcase).toHaveAttribute("data-showcase-device", "desktop");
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

    // Locate sticky scroll track bounds
    const trackBounds = await showcase.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return {
        top: rect.top + window.scrollY,
        height: rect.height,
      };
    });
    expect(trackBounds.height).toBeGreaterThan(3200);

    const startY = trackBounds.top;
    const travel = Math.max(1200, trackBounds.height - 900);

    const beats = [
      {
        name: "stage5-desktop-opening",
        ratio: 0.12,
        expectedSlide: "01",
        expectedPhase: "opening",
      },
      {
        name: "stage5-desktop-fullscreen-1",
        ratio: 0.34,
        expectedSlide: "01",
        expectedPhase: "fullscreen",
      },
      {
        name: "stage5-desktop-fullscreen-2",
        ratio: 0.54,
        expectedSlide: "02",
        expectedPhase: "fullscreen",
      },
      {
        name: "stage5-desktop-fullscreen-3",
        ratio: 0.73,
        expectedSlide: "03",
        expectedPhase: "fullscreen",
      },
      {
        name: "stage5-desktop-closing",
        ratio: 0.94,
        expectedSlide: "03",
        expectedPhase: "closing",
      },
    ];

    for (const beat of beats) {
      await page.evaluate((y) => window.scrollTo(0, y), Math.round(startY + travel * beat.ratio));
      await page.waitForTimeout(550);
      await expect(showcase).toHaveAttribute("data-active-slide", beat.expectedSlide);
      await expect(showcase).toHaveAttribute("data-showcase-phase", beat.expectedPhase);
      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${beat.name}.png`, fullPage: false });
      }
    }

    // Scroll cleanly past sticky track into Featured Projects & verify GSAP card stagger completes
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

    // Navigate away -> verify clean WebGL teardown
    await page.getByRole("navigation", { name: "主导航" }).locator('a[href="/projects"]').click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(page.locator("canvas")).toHaveCount(0);

    // Navigate back to homepage -> verify clean re-mount with zero errors
    await page.getByRole("navigation", { name: "主导航" }).locator('a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await showcase.scrollIntoViewIfNeeded();
    await expect(showcase).toHaveAttribute("data-canvas-ready", "true", { timeout: 15_000 });

    expect(consoleErrors).toEqual([]);
  });

  test("tablet 768px & mobile 390px: switches to phone-only showcase with zero horizontal overflow", async ({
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
      await page.waitForTimeout(600);

      await expect(showcase).toHaveAttribute("data-showcase-device", "mobile");

      // Interactive project slide tabs work smoothly on tablet/mobile
      const thirdTab = showcase.getByRole("tab").nth(2);
      await thirdTab.click();
      await page.waitForTimeout(500);
      await expect(thirdTab).toHaveAttribute("aria-selected", "true");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `Overflow on ${vp.label}`).toBeLessThanOrEqual(1);

      if (SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/${vp.shot}`, fullPage: false });
      }
    }
  });

  test("prefers-reduced-motion: disables 3D canvas while keeping device-aware static preview readable", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(webUrl("/"));

    const showcase = page.locator("section[aria-labelledby='device-showcase-heading']");
    await showcase.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);

    await expect(showcase).toHaveAttribute("data-showcase-mode", "static-fallback");
    await expect(showcase).toHaveAttribute("data-showcase-device", "desktop");
    await expect(showcase).toContainText("REDUCED MOTION PREVIEW");
    await expect(page.locator("canvas")).toHaveCount(0);
  });

  test("WebGL unavailable fallback: gracefully displays static showcase without crashing", async ({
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
    expect(pageErrors).toEqual([]);
  });
});
