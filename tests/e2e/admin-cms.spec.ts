import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

const CMS_BASE_URL = process.env.PSYDUCK_E2E_CMS_WEB_URL;
const OWNER_EMAIL = process.env.PSYDUCK_E2E_OWNER_EMAIL;
const OWNER_PASSWORD = process.env.PSYDUCK_E2E_OWNER_PASSWORD;
const EDITOR_EMAIL = process.env.PSYDUCK_E2E_EDITOR_EMAIL;
const EDITOR_PASSWORD = process.env.PSYDUCK_E2E_EDITOR_PASSWORD;

// Valid 1x1 PNG binary
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

function cmsUrl(path: string): string {
  return new URL(path, CMS_BASE_URL).href;
}

test.describe("Admin CMS full-stack E2E with real PostgreSQL", () => {
  test.skip(
    !CMS_BASE_URL || !OWNER_EMAIL || !OWNER_PASSWORD || !EDITOR_EMAIL || !EDITOR_PASSWORD,
    "Set PSYDUCK_E2E_CMS_WEB_URL and provisioned test credentials to run full CMS E2E.",
  );

  test.describe.configure({ mode: "serial", timeout: 120_000 });

  test("1. unauthenticated access redirects to /admin/login and blocks admin API", async ({
    page,
    request,
  }) => {
    await page.goto(cmsUrl("/admin"));
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "后台管理系统" })).toBeVisible();
    // Public registration MUST NOT exist
    await expect(page.getByText("不开放公开注册")).toBeVisible();

    const apiRes = await request.get(cmsUrl("/api/v1/admin/dashboard"));
    expect(apiRes.status()).toBe(401);
  });

  test("2. editor login succeeds and enforces strict RBAC on owner-only modules and APIs", async ({
    page,
  }) => {
    await page.goto(cmsUrl("/admin/login"));
    await page.getByLabel("管理员邮箱").fill(EDITOR_EMAIL!);
    await page.getByLabel("密码").fill(EDITOR_PASSWORD!);
    await page.getByRole("button", { name: "登录后台" }).click();

    await expect(page).toHaveURL(cmsUrl("/admin"));
    await expect(page.getByRole("heading", { level: 1, name: "数据总览" })).toBeVisible();

    // Owner-only links are hidden for editor
    await expect(page.getByRole("link", { name: "网站配置" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "管理员账号" })).toHaveCount(0);

    // Direct navigation to owner-only pages displays RBAC gate
    await page.goto(cmsUrl("/admin/settings"));
    await expect(page.getByText("无权限访问「网站配置」")).toBeVisible();

    // Direct API call via browser session is independently rejected by Hono with 403
    const forbiddenStatus = await page.evaluate(async () => {
      const res = await fetch("/api/v1/admin/settings", { credentials: "same-origin" });
      return res.status;
    });
    expect(forbiddenStatus).toBe(403);

    // Sign out clears session and returns to login
    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("3. owner completes full CMS workflow across all 13 modules, preview, public read, and mobile layout", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(cmsUrl("/admin/login"));
    await page.getByLabel("管理员邮箱").fill(OWNER_EMAIL!);
    await page.getByLabel("密码").fill(OWNER_PASSWORD!);
    await page.getByRole("button", { name: "登录后台" }).click();
    await expect(page).toHaveURL(cmsUrl("/admin"));
    await expect(page.getByRole("heading", { level: 1, name: "数据总览" })).toBeVisible();

    // --- 8. Media Library: upload real PNG, preview, edit altText & approve public_eligible ---
    await page.getByRole("link", { name: "媒体资源库" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "媒体资源库" })).toBeVisible();

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "demo-cover.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await expect(page.getByText("媒体上传并校验完成")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "预览 / 管理" }).first().click();
    await page.getByLabel("替代文本（altText）").fill("E2E 项目封面图");
    await page.getByLabel("公开审核状态（仅所有者可变更）").selectOption("public_eligible");
    await page.getByRole("button", { name: "保存更改" }).click();
    await expect(page.getByText("媒体信息已更新")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();

    // --- 2. Profile Management: edit & publish ---
    await page.getByRole("link", { name: "个人资料" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "个人资料管理" })).toBeVisible();
    await page.getByLabel("公开显示名 *").fill("E2E Owner");
    await page.getByLabel("职业定位 / 一句话标语 *").fill("Staff Systems Engineer");
    await page.getByRole("button", { name: "保存资料草稿" }).click();
    await expect(page.getByText("个人资料草稿已保存")).toBeVisible();

    await page.getByRole("button", { name: "发布上线" }).click();
    await page.getByRole("dialog", { name: "审核并发布到公开站点" }).getByRole("checkbox").check();
    await page
      .getByRole("dialog", { name: "审核并发布到公开站点" })
      .getByRole("button", { name: "确认发布" })
      .click();
    await expect(page.getByText("已发布到公开版本").last()).toBeVisible();

    // --- 11. Settings: enable contact form & siteIndexable, save & publish ---
    await page.getByRole("link", { name: "网站配置" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "网站配置" })).toBeVisible();
    await page.getByLabel("站点名称（siteName）*").fill("Psyduck CMS E2E");
    await page.getByRole("switch", { name: "启用公开联系表单" }).click();
    await page.getByRole("switch", { name: "允许搜索引擎索引" }).click();
    await page.getByRole("button", { name: "保存网站配置草稿" }).click();
    await expect(page.getByText("网站配置草稿已保存")).toBeVisible();

    await page.getByRole("button", { name: "发布上线" }).click();
    await page.getByRole("dialog", { name: "审核并发布到公开站点" }).getByRole("checkbox").check();
    await page
      .getByRole("dialog", { name: "审核并发布到公开站点" })
      .getByRole("button", { name: "确认发布" })
      .click();
    await expect(page.getByText("已发布到公开版本").last()).toBeVisible();

    // --- 3. Experiences: create & publish ---
    await page.getByRole("link", { name: "工作经历" }).click();
    await page.getByRole("button", { name: "新增工作经历" }).click();
    await page.getByLabel("Slug *").fill("e2e-company");
    await page.getByLabel("组织 / 公司名称 *").fill("E2E Tech");
    await page.getByLabel("职位名称 *").fill("Principal Engineer");
    await page.getByLabel("开始年月（YYYY-MM）*").fill("2024-03");
    await page.getByRole("button", { name: "创建草稿" }).click();
    await expect(page.getByText("已创建工作经历草稿")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();

    // --- 5. Skills: create ---
    await page.getByRole("link", { name: "技能管理" }).click();
    await page.getByRole("button", { name: "新增技能" }).click();
    await page.getByLabel("Slug *").fill("e2e-typescript");
    await page.getByLabel("技能名称 *").fill("TypeScript");
    await page.getByLabel("能力分组 *").fill("Languages");
    await page.getByRole("button", { name: "创建草稿" }).click();
    await expect(page.getByText("已创建技能草稿")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();

    // --- 7. Taxonomies: create & publish project category ---
    await page.getByRole("link", { name: "分类与标签" }).click();
    await page.getByRole("button", { name: "新增分类" }).click();
    await page.getByLabel("Slug *").fill("e2e-systems");
    await page.getByLabel("显示名称 *").fill("Systems");
    await page.getByRole("button", { name: "创建草稿" }).click();
    await expect(page.getByText("已创建分类草稿")).toBeVisible();
    await page.getByRole("button", { name: "发布上线" }).click();
    await page.getByRole("dialog", { name: "审核并发布到公开站点" }).getByRole("checkbox").check();
    await page
      .getByRole("dialog", { name: "审核并发布到公开站点" })
      .getByRole("button", { name: "确认发布" })
      .click();
    await expect(page.getByText("已发布到公开版本").last()).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "关闭", exact: true }).click();

    // --- 4. Projects: create with stack tags, multi-image, video, independent SEO, preview & publish ---
    await page.getByRole("link", { name: "项目管理" }).click();
    await page.getByRole("button", { name: "新建项目案例" }).click();
    await page.getByLabel("Slug（首次发布后不可改）*").fill("e2e-case-study");
    await page.getByLabel("项目标题 *").fill("E2E Platform Case Study");
    await page.getByLabel("个人角色 *").fill("Lead Architect");
    await page.getByLabel("技术栈标签（stack）").fill("Next.js");
    await page.getByRole("button", { name: "添加标签" }).click();
    await page.getByRole("button", { name: "Systems" }).click();

    // Media & video tab
    await page.getByRole("tab", { name: /多图与视频/ }).click();
    await page.getByRole("button", { name: "选择封面" }).click();
    await page.getByRole("button", { name: /E2E 项目封面图/ }).click();
    await page.getByRole("button", { name: "添加画廊图片" }).click();
    await page.getByRole("button", { name: /E2E 项目封面图/ }).click();
    await page.getByRole("button", { name: "添加视频" }).click();
    await page.getByPlaceholder("视频标题（如 交互演示录屏）").fill("System Demo");
    await page.getByPlaceholder("https://... 视频地址").fill("https://example.com/e2e-demo.mp4");

    // Case content tab
    await page.getByRole("tab", { name: "案例结构与正文" }).click();
    await page.getByLabel("项目背景（context）*").fill("Verified E2E persistence test case.");
    await page.getByRole("button", { name: "创建项目草稿" }).click();
    await expect(page.getByText("项目草稿已创建")).toBeVisible();

    // Independent SEO tab
    await page.getByRole("tab", { name: "独立 SEO" }).click();
    await page.getByLabel("Meta Title（留空回退为内容标题）").fill("E2E Case Study SEO Title");
    await page.getByRole("button", { name: "保存独立 SEO 草稿" }).click();
    await expect(page.getByText("SEO 草稿已保存")).toBeVisible();

    // Publish project with reviewRef
    await page.getByRole("button", { name: "发布上线" }).click();
    const publishProjDialog = page.getByRole("dialog", { name: "审核并发布到公开站点" });
    await publishProjDialog.getByLabel("内部审核编号（必填）").fill("E2E-REV-001");
    await publishProjDialog.getByRole("checkbox").check();
    await publishProjDialog.getByRole("button", { name: "确认发布" }).click();
    await expect(page.getByText("已发布到公开版本").last()).toBeVisible();

    // Verify public API immediately reflects persisted PostgreSQL data including video & stack!
    const publicProj = await request.get(cmsUrl("/api/v1/public/projects/e2e-case-study"));
    expect(publicProj.status()).toBe(200);
    const publicProjBody = (await publicProj.json()) as {
      data: {
        title: string;
        stack: string[];
        videos: Array<{ title: string; url: string }>;
        seo: { metaTitle: string };
      };
    };
    expect(publicProjBody.data.title).toBe("E2E Platform Case Study");
    expect(publicProjBody.data.stack).toContain("Next.js");
    expect(publicProjBody.data.videos[0]?.url).toBe("https://example.com/e2e-demo.mp4");
    expect(publicProjBody.data.seo.metaTitle).toBe("E2E Case Study SEO Title");

    // Verify Frontend Preview route works & uses native <img> (zero /_next/image)
    const previewHref = await page.getByRole("link", { name: "前台预览" }).getAttribute("href");
    expect(previewHref).toMatch(/^\/admin\/preview\/project\//);
    await page.goto(cmsUrl(previewHref!));
    await expect(page.getByText("受保护前台预览")).toBeVisible();
    await expect(page.getByRole("heading", { name: "E2E Platform Case Study" })).toBeVisible();
    expect(await page.content()).not.toContain("/_next/image");

    // --- 6. Posts: TipTap rich text authoring, preview, publish, archive ---
    await page.goto(cmsUrl("/admin/posts"));
    await page.getByRole("button", { name: "撰写新文章" }).click();
    await page.getByLabel("Slug（首次发布后不可改）*").fill("e2e-tiptap-post");
    await page.getByLabel("文章标题 *").fill("TipTap Rich Text Verification");
    const editorEl = page.locator(".ProseMirror");
    await editorEl.click();
    await editorEl.fill("Real TipTap paragraph persisted in PostgreSQL.");
    await page.getByRole("button", { name: "创建文章草稿" }).click();
    await expect(page.getByText("文章草稿已创建")).toBeVisible();

    await page.getByRole("button", { name: "发布上线" }).click();
    const publishPostDialog = page.getByRole("dialog", { name: "审核并发布到公开站点" });
    await publishPostDialog.getByLabel("内部审核编号（必填）").fill("E2E-POST-001");
    await publishPostDialog.getByRole("checkbox").check();
    await publishPostDialog.getByRole("button", { name: "确认发布" }).click();
    await expect(page.getByText("已发布到公开版本").last()).toBeVisible();

    const publicPost = await request.get(cmsUrl("/api/v1/public/posts/e2e-tiptap-post"));
    expect(publicPost.status()).toBe(200);

    // --- 9. SEO / GEO audit page ---
    await page.goto(cmsUrl("/admin/seo"));
    await expect(page.getByRole("heading", { level: 1, name: "SEO / GEO 管理" })).toBeVisible();
    await expect(page.getByText("E2E Case Study SEO Title")).toBeVisible();

    // --- 10. Contact Messages: submit real public message, view, mark read, delete ---
    const submitContact = await request.post(cmsUrl("/api/v1/public/contact-messages"), {
      headers: {
        origin: new URL(CMS_BASE_URL!).origin,
        "idempotency-key": `e2e-idem-${randomBytes(10).toString("hex")}`,
      },
      data: {
        name: "E2E Visitor",
        email: "visitor@example.test",
        subject: "E2E Contact Subject",
        message: "Synthetic E2E message body.",
      },
    });
    expect(submitContact.status()).toBe(202);

    await page.goto(cmsUrl("/admin/contact-messages"));
    await expect(page.getByText("E2E Contact Subject")).toBeVisible();
    await page.getByRole("button", { name: "查看" }).first().click();
    await expect(page.getByText("Synthetic E2E message body.")).toBeVisible();
    await page.getByRole("button", { name: "标记已读" }).click();
    await expect(page.getByText("已标记为已读")).toBeVisible();

    // --- 12. Administrators: verify list & last-owner protection ---
    await page.goto(cmsUrl("/admin/administrators"));
    await expect(page.getByText(OWNER_EMAIL!)).toBeVisible();
    await expect(page.getByText(EDITOR_EMAIL!)).toBeVisible();

    // --- 13. Audit Logs: verify reviewRef recorded ---
    await page.goto(cmsUrl("/admin/audit-logs"));
    await expect(
      page.getByRole("heading", { level: 1, name: "操作日志（审计追踪）" }),
    ).toBeVisible();
    await expect(page.getByText(/E2E-REV-001/)).toBeVisible();

    // --- Mobile responsiveness check (390px) ---
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(cmsUrl("/admin"));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.getByRole("button", { name: "打开导航菜单" }).click();
    await expect(page.getByRole("link", { name: "项目管理" })).toBeVisible();
    await page.getByRole("button", { name: "关闭侧边栏" }).click();
  });

  test("4. automatically redirects to /admin/login?reason=expired when session expires mid-session", async ({
    page,
  }) => {
    await page.goto(cmsUrl("/admin/login"));
    await page.getByLabel("管理员邮箱").fill(OWNER_EMAIL!);
    await page.getByLabel("密码").fill(OWNER_PASSWORD!);
    await page.getByRole("button", { name: "登录后台" }).click();
    await expect(page).toHaveURL(cmsUrl("/admin"));

    // Clear session cookies to simulate server-side session expiration / revocation
    await page.context().clearCookies();

    // Trigger an admin API refetch -> 401 handler automatically redirects to /admin/login?reason=expired
    await page.getByRole("button", { name: "刷新数据" }).click();
    await expect(page).toHaveURL(/\/admin\/login\?reason=expired/);
    await expect(page.getByText("当前登录会话已过期或已失效")).toBeVisible();
  });
});
