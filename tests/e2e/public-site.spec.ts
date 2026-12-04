import { expect, test } from "@playwright/test";

const PUBLIC_WEB_URL = process.env.PSYDUCK_E2E_PUBLIC_WEB_URL;
const PUBLIC_API_URL = process.env.PSYDUCK_E2E_PUBLIC_API_URL;
const OWNER_EMAIL = process.env.PSYDUCK_E2E_OWNER_EMAIL;
const OWNER_PASSWORD = process.env.PSYDUCK_E2E_OWNER_PASSWORD;
const SCREENSHOT_DIR = process.env.PSYDUCK_E2E_SCREENSHOT_DIR;

function webUrl(path: string): string {
  if (!PUBLIC_WEB_URL) {
    throw new Error("PSYDUCK_E2E_PUBLIC_WEB_URL is not configured");
  }
  return new URL(path, PUBLIC_WEB_URL).href;
}

test.describe("Public personal brand website (full-stack PostgreSQL + Hono + Next.js)", () => {
  test.skip(
    !PUBLIC_WEB_URL || !PUBLIC_API_URL || !OWNER_EMAIL || !OWNER_PASSWORD,
    "Requires live PostgreSQL + seeded public site servers",
  );

  test("renders all 8 public routes with live Hono API data, metadata, JSON-LD, gallery, TOC, PDF resume, and contact persistence", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Homepage: Hero, Hardware Showcase, Featured Projects, Skills, Experiences, Latest Posts, JSON-LD
    const homeRes = await page.goto(webUrl("/"));
    expect(homeRes?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Lin Chen" })).toBeVisible();
    await expect(page.getByText("全栈架构师 · 交互系统与设计工程专家").first()).toBeVisible();
    await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();
    await expect(page.getByText("Next.js 16 渲染管线深度实践").first()).toBeVisible();

    const canonicalHome = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonicalHome).toBe("https://psyduck.example.com/");

    const homeJsonLd = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    expect(homeJsonLd).toContain('"@type":"WebSite"');
    expect(homeJsonLd).toContain('"@type":"Person"');
    expect(homeJsonLd).toContain("Lin Chen");

    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/home-dark-desktop.png`, fullPage: false });
    }

    // Toggle to Light mode and capture visual screenshot
    await page.getByRole("button", { name: "切换到浅色主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(260);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/home-light-desktop.png`, fullPage: false });
    }
    // Switch back to dark for remaining screenshots
    await page.getByRole("button", { name: "切换到深色主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    // Scroll to Hardware Showcase & capture visual screenshot
    await page.locator("#device-showcase-heading").scrollIntoViewIfNeeded();
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(260);
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/home-showcase-desktop.png`,
        fullPage: false,
      });
    }

    // 2. About Page
    const aboutRes = await page.goto(webUrl("/about"));
    expect(aboutRes?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Lin Chen" })).toBeVisible();
    await expect(page.getByText("Nebula Cloud Labs")).toBeVisible();
    await expect(page.getByText("前端架构与渲染")).toBeVisible();
    const aboutJsonLd = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    expect(aboutJsonLd).toContain('"@type":"ProfilePage"');

    // 3. Projects List + Category GET Filter + Empty Filter State + noindex on filtered URL
    const projectsRes = await page.goto(webUrl("/projects"));
    expect(projectsRes?.status()).toBe(200);
    await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();
    await expect(page.getByText("Pulse Mobile Telemetry").first()).toBeVisible();

    await page
      .getByRole("navigation", { name: "项目分类筛选" })
      .getByRole("link", { name: "Web 平台" })
      .click();
    await expect(page).toHaveURL(/\/projects\?category=web-platform/);
    await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();
    const filteredRobots = await page.locator('meta[name="robots"]').getAttribute("content");
    expect(filteredRobots).toContain("noindex");
    expect(filteredRobots).toContain("follow");

    await page.goto(webUrl("/projects?category=non-existent-category"));
    await expect(page.getByText("当前筛选条件下暂无匹配项目")).toBeVisible();
    await page.getByRole("link", { name: "清除筛选条件" }).click();
    await expect(page).toHaveURL(/\/projects$/);

    // 4. Project Detail: Specs, Cover, Architecture, Outcomes, Gallery Lightbox, Video, TipTap, JSON-LD
    const projectRes = await page.goto(webUrl("/projects/orion-studio"));
    expect(projectRes?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Orion Distributed Studio" }),
    ).toBeVisible();
    await expect(page).toHaveTitle(/Orion SEO Title/);
    await expect(page.getByText("基于多区域边缘节点与 PostgreSQL 读副本构建")).toBeVisible();
    await expect(page.getByText("首屏 LCP 稳定控制在 1.1s 以内")).toBeVisible();
    await expect(page.getByText("Orion 交互演示视频")).toBeVisible();
    await expect(page.getByText("架构深度复盘段落")).toBeVisible();

    const projectJsonLd = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    expect(projectJsonLd).toContain('"@type":"CreativeWork"');

    // Open gallery lightbox and close via Escape
    await page.getByRole("button", { name: /放大查看图集第 1 张/ }).click();
    await expect(page.getByRole("dialog", { name: "项目图集预览" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "项目图集预览" })).toHaveCount(0);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: `${SCREENSHOT_DIR}/project-detail-desktop.png`,
        fullPage: false,
      });
    }

    // Missing project slug returns true HTTP 404
    const missingProject = await request.get(webUrl("/projects/does-not-exist-404"));
    expect(missingProject.status()).toBe(404);

    // 5. Blog List + Category & Tag GET Filters
    const blogRes = await page.goto(webUrl("/blog"));
    expect(blogRes?.status()).toBe(200);
    await expect(page.getByText("Next.js 16 渲染管线深度实践").first()).toBeVisible();
    await expect(page.getByText("Hono 与 Drizzle 强类型 API 设计").first()).toBeVisible();

    await page
      .getByRole("navigation", { name: "文章标签筛选" })
      .getByRole("link", { name: "#SSR" })
      .click();
    await expect(page).toHaveURL(/\/blog\?tag=ssr/);
    const blogFilteredRobots = await page.locator('meta[name="robots"]').getAttribute("content");
    expect(blogFilteredRobots).toContain("noindex");

    // 6. Blog Detail: TipTap HTML, Server-Side Syntax Highlighting, Sticky TOC, Related Posts, Article JSON-LD
    const postRes = await page.goto(webUrl("/blog/nextjs-16-rendering-pipeline"));
    expect(postRes?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: "Next.js 16 渲染管线深度实践" }),
    ).toBeVisible();
    await expect(page.locator("nav[aria-label='文章目录'] a")).toHaveCount(2);
    // Verify server-side syntax highlighting emitted semantic token spans
    await expect(page.locator("pre code .tok-keyword").first()).toBeVisible();
    // Related post from real /related endpoint
    await expect(page.getByText("相关技术文章")).toBeVisible();
    await expect(page.getByText("Hono 与 Drizzle 强类型 API 设计")).toBeVisible();

    const articleJsonLd = await page
      .locator('script[type="application/ld+json"]')
      .first()
      .textContent();
    expect(articleJsonLd).toContain('"@type":"Article"');

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/blog-detail-desktop.png`, fullPage: false });
    }

    const missingPost = await request.get(webUrl("/blog/does-not-exist-404"));
    expect(missingPost.status()).toBe(404);

    // 7. Online Resume + Real PDF Download
    const resumeRes = await page.goto(webUrl("/resume"));
    expect(resumeRes?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Lin Chen" })).toBeVisible();
    await expect(page.getByText("Nebula Cloud Labs")).toBeVisible();
    const pdfLink = page.getByRole("link", { name: "下载简历 PDF" });
    await expect(pdfLink).toBeVisible();
    const pdfHref = await pdfLink.getAttribute("href");
    expect(pdfHref).toBeTruthy();

    const pdfDownload = await request.get(webUrl(pdfHref!));
    expect(pdfDownload.status()).toBe(200);
    expect(pdfDownload.headers()["content-type"]).toContain("application/pdf");
    expect(pdfDownload.headers()["accept-ranges"]).toBe("bytes");
    expect(pdfDownload.headers()["x-robots-tag"]).toBe("noindex");

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/resume-desktop.png`, fullPage: false });
    }

    // 8. Contact Page: Client Validation + Real POST to Hono + Persistence Check in PostgreSQL
    const contactRes = await page.goto(webUrl("/contact"));
    expect(contactRes?.status()).toBe(200);
    await expect(page.getByText("lin@psyduck.example.com")).toBeVisible();

    // Validation check with invalid email
    await page.getByLabel(/你的称呼/).fill("测试访客");
    await page.getByLabel(/联系邮箱/).fill("invalid-email");
    await page.getByLabel(/沟通主题/).fill("合作咨询");
    await page.getByLabel(/消息正文/).fill("测试消息内容");
    await page.getByRole("button", { name: "发送消息" }).click();
    await expect(page.getByText("请输入有效的电子邮箱地址。")).toBeVisible();

    // Real submission
    const uniqueSubject = `E2E 前台联调咨询 ${Date.now()}`;
    await page.getByLabel(/联系邮箱/).fill("visitor@example.com");
    await page.getByLabel(/沟通主题/).fill(uniqueSubject);
    await page.getByLabel(/消息正文/).fill("希望讨论全栈架构与 Next.js 性能优化合作。");
    const [submitRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/v1/public/contact-messages") &&
          res.request().method() === "POST",
      ),
      page.getByRole("button", { name: "发送消息" }).click(),
    ]);
    expect(submitRes.status()).toBe(202);
    await expect(page.getByRole("status")).toContainText("留言已提交");
    await expect(page.getByLabel(/沟通主题/)).toHaveValue("");

    // Verify message persisted to PostgreSQL via Admin API
    const signInRes = await request.post(`${PUBLIC_API_URL}/api/auth/sign-in/email`, {
      headers: {
        Origin: new URL(PUBLIC_WEB_URL!).origin,
        "Content-Type": "application/json",
      },
      data: { email: OWNER_EMAIL, password: OWNER_PASSWORD },
    });
    expect(signInRes.status()).toBe(200);
    const messagesRes = await request.get(
      `${PUBLIC_API_URL}/api/v1/admin/contact-messages?page=1&pageSize=20`,
    );
    expect(messagesRes.status()).toBe(200);
    const messagesBody = (await messagesRes.json()) as { data: Array<{ subject: string }> };
    expect(messagesBody.data.some((m) => m.subject === uniqueSubject)).toBe(true);

    // 9. Sitemap & Robots SEO verification
    const [sitemapRes, robotsRes] = await Promise.all([
      request.get(webUrl("/sitemap.xml")),
      request.get(webUrl("/robots.txt")),
    ]);
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain("https://psyduck.example.com/projects/orion-studio");
    expect(sitemapXml).toContain("https://psyduck.example.com/blog/nextjs-16-rendering-pipeline");

    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain("Disallow: /admin/");
    expect(robotsTxt).toContain("User-Agent: GPTBot");
    expect(robotsTxt).toContain("User-Agent: Google-Extended");
    expect(robotsTxt).toContain("Sitemap: https://psyduck.example.com/sitemap.xml");
  });

  test("mobile 390px viewport navigation drawer and zero horizontal overflow across all 8 routes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const routes = [
      "/",
      "/about",
      "/projects",
      "/projects/orion-studio",
      "/blog",
      "/blog/nextjs-16-rendering-pipeline",
      "/resume",
      "/contact",
    ];

    for (const route of routes) {
      const res = await page.goto(webUrl(route));
      expect(res?.status(), `Mobile status on ${route}`).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `Mobile horizontal overflow on ${route}`).toBeLessThanOrEqual(1);
    }

    await page.goto(webUrl("/"));
    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SCREENSHOT_DIR}/home-dark-mobile.png`, fullPage: false });
    }

    await page.getByRole("button", { name: "打开导航菜单" }).click();
    const drawer = page.getByRole("dialog", { name: "移动端导航" });
    await expect(drawer).toBeVisible();
    await drawer.locator('a[href="/projects"]').click();
    await expect(page).toHaveURL(/\/projects$/);
  });

  test.describe("without JavaScript (strict SSR readability & crawlability)", () => {
    test.use({ javaScriptEnabled: false });

    test("all core public content, syntax highlighting, TOC, and filter links render cleanly without JS", async ({
      page,
    }) => {
      await page.goto(webUrl("/"));
      await expect(page.getByRole("heading", { level: 1, name: "Lin Chen" })).toBeVisible();
      await expect(page.getByText("Orion Distributed Studio").first()).toBeVisible();

      await page.goto(webUrl("/blog/nextjs-16-rendering-pipeline"));
      await expect(
        page.getByRole("heading", { level: 1, name: "Next.js 16 渲染管线深度实践" }),
      ).toBeVisible();
      await expect(page.locator("pre code .tok-keyword").first()).toBeVisible();
      await expect(page.locator("details summary")).toContainText("展开文章目录");

      await page.goto(webUrl("/projects/orion-studio"));
      await expect(
        page.getByRole("heading", { level: 1, name: "Orion Distributed Studio" }),
      ).toBeVisible();
      await expect(page.getByText("首屏 LCP 稳定控制在 1.1s 以内")).toBeVisible();

      await page.goto(webUrl("/resume"));
      await expect(page.getByRole("link", { name: "下载简历 PDF" })).toBeVisible();
    });
  });
});
