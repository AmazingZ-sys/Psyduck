# 执行进度

## 当前状态

**阶段 7（生产部署系统）已完成开发并在完全隔离的本地测试环境中跑通完整发布、升级、非法降级拦截、版本一致冒烟与回滚演练。** 未对任何真实生产服务器、生产数据库或远端仓库执行正式发布，待配置真实 GitHub Secrets / Variables、VPS 与 Vercel 项目凭据后即可通过 GitHub Release Published 触发正式上线。

阶段 0 将用户粘贴的产品简报作为范围和验收要求，将简历和公司项目目录作为内容证据。当前使用暂名 Personal Brand Platform，工作区保留 Psyduck 名称。

## 2026-12-03 · 阶段 0

| 检查项 | 状态 | 记录 |
| --- | --- | --- |
| 工作区与任务范围 | 完成 | `main` 起始仅含 `README.md`。已建立[阅读入口](../README.md)和[产品需求](PRD.md) |
| 候选案例与资料 | 完成 | [内容证据](CONTENT-EVIDENCE.md)记录五项待确认草稿。WonderCV、Ordz Games / BitBoy、B4fomo Web 和桌面端获得部分静态技术佐证。荷福智筑暂以简历为线索。个人职责、指标和公开授权待核验 |
| 总体架构、数据库、API 与安全 | 完成 | 已编写[架构](ARCHITECTURE.md)、[ER 和数据设计](DATABASE.md)、[接口](API.md)与[安全](SECURITY.md)。后台权限、公开查询、媒体边界和发布修订使用同一设计 |
| 页面、CMS、动画、SEO/GEO | 完成 | 已编写[前台](FRONTEND.md)、[后台](ADMIN.md)、[动画](ANIMATION.md)和[SEO/GEO](SEO-GEO.md)，核对路由、服务器渲染、缓存与索引控制 |
| 技术版本和工程验收 | 完成 | 已核对[依赖候选](DEPENDENCIES.md)，编写[ADR 与风险](ADR.md)、[部署](DEPLOYMENT.md)、[测试](TESTING.md)、[开发计划](DEVELOPMENT.md)和[变更日志](CHANGELOG.md) |
| 交付核对 | 完成 | Markdown 结构、仓库内链接、Mermaid 语法、JSON 示例和空白检查通过。审阅了内容状态流、SEO 缓存、认证回调、备份、回滚和案例披露范围 |

## 验证记录

| 验证 | 结果 |
| --- | --- |
| `git status --short --branch`、`git ls-files` | 确认当前分支和初始文件，再按文档列表检查最终改动 |
| npm Registry 发布数据和官方文档核对 | 记录候选版本及 peer 约束。默认 shell 的 Node/pnpm 版本与目标不同。阶段 1 复核实际安装、构建和托管环境。TypeScript 使用与 ESLint 工具链相容的 6.0 分支。本地媒体采用文件适配器，隔离环境验证 R2 |
| Markdown、Mermaid、JSON 和空白检查 | 解析 18 份 Markdown（含 README），校验仓库内链接与表格，成功解析架构、ER、发布流程三张图和两个 JSON 示例。`git diff --check` 配合全量文档空白检查通过 |
| 业务与部署验证 | 尚未执行。测试入口、真实联调和发布演练在[开发计划](DEVELOPMENT.md)按阶段验收 |

## 阶段 0 留存事项

- 域名、Vercel/VPS/R2 配置、公开显示名、简历 PDF、候选项目素材和量化成果的公开范围目前待确认。首发网站保留审核与索引开关。

## 2026-12-03 · 阶段 1

用户已确认设计。已完成 pnpm Workspace、Turborepo、两个独立应用、七个共享包、TypeScript/ESLint/Prettier、环境变量模板、开发命令和基础 GitHub CI。使用方式见[开发说明](DEVELOPMENT.md)。

| 命令或检查 | 实测结果 |
| --- | --- |
| `CI=1 pnpm install --frozen-lockfile` | 通过。使用 Node 24.23.0、pnpm 12.26.0，冻结锁文件和严格 peer 检查通过 |
| `pnpm build` | 8 个构建任务全部通过。生成 Next.js 静态首页和 Hono Node.js 产物 |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 全部通过。ESLint 使用零警告门槛，类型检查覆盖工作区和 Playwright 配置、用例 |
| `pnpm test` | Vitest 2 个文件、8 项通过。覆盖 API 的健康、就绪、公开状态、OpenAPI 及环境变量 |
| `pnpm test:e2e` | Playwright 8 项通过。启动两个生产构建，覆盖桌面 Chromium 和 Pixel 7 模拟视口的同源请求、404 和无 JavaScript 表单 |
| `pnpm dev` | Web `3000` 和 API `4000` 同时启动，首页、健康探针、同源状态请求均返回 HTTP 200 |
| `pnpm dev:web`、`pnpm dev:api` | 分别启动。API 关闭时 Web 首页返回 200，Web 关闭时 API 健康和就绪探针返回 200。Next.js 生产入口也在 API 关闭时独立返回首页 200 |
| PostgreSQL 18.7 | Compose 启动并通过健康检查。配置可达数据库时 `/readyz` 返回 200，配置不可达地址时返回 503，两种情况 `/healthz` 均返回 200 |
| `docker build -f infrastructure/docker/Dockerfile.api -t psyduck-api:stage1 .` | 裁剪工作区后完成镜像构建。容器以 `node` 用户运行，连接 PostgreSQL 后健康和就绪检查均返回 200 |
| 基础 CI | 工作流通过 actionlint 1.7.12，本地执行其冻结安装、检查、构建与测试命令。远端 GitHub Actions 等待仓库触发 |

兼容性记录。Next.js 16.5 的类型声明使用 `PromiseWithResolvers`，Web 专用 TS 配置加入 ES2024 库。Drizzle 0.45.4 在 TypeScript 6.0.3 下的声明错误已记入 ADR，当前阶段的就绪检查使用 `pg` 执行 `SELECT 1`。业务 Schema 与迁移接入时重新验证正式 ORM 组合。详见[架构决策](ADR.md)。

## 2026-12-03 · 阶段 2（后端系统开发）

已完成 PostgreSQL 连接池、Drizzle ORM 完整 15 表 Schema、正式版本化 SQL 迁移（`packages/database/migrations/0000_initial_schema.sql`）、幂等 Seed、Better Auth 1.7.29 认证（关闭公开注册 + 路由白名单 + 管理员受控预置命令）、双角色 RBAC（`owner`/`editor`）、PostgreSQL 限流桶、结构化请求日志、统一错误处理、公开与管理 OpenAPI 3.1 契约、文件上传及真实字节校验流水线（Sharp 图片去 EXIF 与多尺寸变体、PDF 安全检查与 Range 下载）以及完整公开/管理 REST API。

| 命令或检查 | 实测结果 |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` | 通过。锁定 `better-auth@1.7.29`、`drizzle-orm@0.45.4`、`drizzle-kit@0.31.11`、`sharp@0.35.6`、`@aws-sdk/client-s3@3.1184.0`、`@aws-sdk/s3-request-presigner@3.1184.0`，零 peer 错误 |
| `drizzle-kit generate --name=initial_schema` & 正式迁移重复验证 | 通过。生成全部 15 张表、约束、复合外键与索引；在 PostgreSQL 18.7 上连续执行 `migrate.js` 两次均输出 `1/1` 且幂等；在空测试库上验证迁移前 `/readyz` 返回 `503`，迁移后返回 `200` |
| `seed.js` 幂等验证 | 通过。首次执行创建 `settings`、`profile` 草稿（`true/true`），重复执行跳过已有数据（`false/false`）；不含任何硬编码管理员密码或私有资料 |
| `eslint . --max-warnings=0` & `prettier --check .` | 全部通过，零错误零警告 |
| 全工作区 TypeScript 编译与类型检查 | 全部通过。通过不透明运行时句柄解耦 `@psyduck/api/types`，使 `@psyduck/api-client` 与 `@psyduck/web` 不引入 Drizzle/Better Auth 后端类型 |
| Vitest 单元 + 真实 PostgreSQL 集成测试（`apps/api`） | 4 个测试文件、22 项测试全部通过（含隔离测试库迁移/Seed、Better Auth 登录登出、注册封禁、RBAC、限流、图片/PDF 上传与 Range、内容全生命周期与 ETag 并发、联系表单幂等、审计日志脱敏、发布事件重试、管理员停用吊销会话、OpenAPI 3.1 契约） |
| Next.js 生产构建 & Playwright 生产冒烟 | 通过。桌面 Chromium 与移动 Pixel 7 共 8 项冒烟用例全部通过，验证同源代理、健康探针与统一 JSON 404 错误及 `X-Request-Id` |
| 留存事项 | 真实 Cloudflare R2 桶联调与独立 outbox worker 向生产/预发布 Web 重验证留待阶段 3–5 配合目标环境凭据验收；本机开发机 Node 为 `v24.15.0`，CI/Docker 仍固定 `.nvmrc` `24.23.0` |

## 2026-12-03 · 阶段 3（后台 CMS 开发）

已完成基于 Refine 5 + shadcn/ui + TipTap 3 的后台 CMS（入口 `/admin`），全面接入真实 Hono 管理 API 与 PostgreSQL 18.7，并扩展项目多图、视频与技术标签契约，实现全部 13 个管理模块、前台真实草稿/已发布预览页（`/admin/preview/[kind]/[id]`）、桌面侧边栏 + 移动端抽屉响应式布局、`401` 登录失效自动清理缓存并跳回登录页，以及 `owner`/`editor` 前后端双层 RBAC 鉴权。

| 命令或检查 | 实测结果 |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` | 通过。新增锁定 `@refinedev/core@5.0.12`、`@refinedev/nextjs-router@7.0.5`、`@refinedev/react-hook-form@5.0.4`、`@tanstack/react-query@5.108.4`、`react-hook-form@7.92.0`、`@tiptap/*@3.35.1`、`lucide-react@0.511.0`、`class-variance-authority@0.7.1`，严格 peer 检查通过 |
| 共享 UI 原语与契约扩展 | 完成 `packages/ui` 14 个 shadcn/ui 原语与深色设计令牌；`@psyduck/contracts` 与 `apps/api` 支持项目 `videos` 数组与公开 `tags`/`videos` 投影，向后兼容已有接口 |
| `apps/api` Vitest 单元与真实 PostgreSQL 18.7 集成测试 | 4 个测试文件、22/22 项全部通过，含新增项目 `videos` 持久化与公开读取集成校验 |
| `apps/web` Next.js 16.5 生产构建 | 通过（Turbopack 编译与 TypeScript 检查均通过），全部 16 条 `/admin/**` 路由均为动态 SSR（`ƒ`），并附加 `Cache-Control: private, no-store` 与 `X-Robots-Tag: noindex, nofollow` 响应头 |
| Playwright 生产冒烟测试（`playwright.config.ts`） | 8 项冒烟用例全部通过（桌面 Chromium 与移动 Pixel 7），8 项需独立数据库环境的 CMS 用例在未设环境变量时按预期跳过 |
| Playwright 全栈 CMS 端到端测试（`tests/e2e/admin-cms.spec.ts`，真实 PostgreSQL 18.7 + 编译版 API + 编译版 Web） | 4/4 用例全部通过：覆盖未登录重定向与 API `401`、`editor` 越权访问与 `403` 拦截、`owner` 全 13 个模块真实 CRUD/上传/预览/发布/公开接口持久化闭环、390px 移动端抽屉无水平溢出，以及会话撤销后触发 `401` 自动跳转 `/admin/login?reason=expired` |
| `eslint . --max-warnings=0`、`prettier --check .`、TypeScript 类型检查与 `git diff --check` | 全部通过，零错误零警告 |
| 留存事项 | 前台公开站点页面与 3D/动效视觉呈现留在阶段 4；真实 Cloudflare R2 对象存储与生产域名部署留在阶段 5 |

## 2026-12-03 · 阶段 4（个人品牌前台网站）

已完成 Apple 产品展示风格、现代科技感与国际化作品集导向的个人品牌公开站点（Next.js 16.5 App Router），完整覆盖全部 8 个核心公开页面（`/`、`/about`、`/projects`、`/projects/[slug]`、`/blog`、`/blog/[slug]`、`/resume`、`/contact`）以及 `/sitemap.xml`、`/robots.txt`、`/api/internal/revalidate` 与全局 404/错误边界。所有公开正文均由 Server Components 直接从 Hono 公共 REST API 获取并经 `@psyduck/contracts` 校验，仅将导航交互、深浅主题切换、硬件滚动叙事、图集灯箱、文章目录高亮与联系表单拆分为轻量 Client Islands；自托管 Instrument Sans + IBM Plex Mono 字体子集，支持深色工作室与浅色阅读双设计体系，并在视觉截图审查中完成亮暗主题与移动端无溢出校准。

| 命令或检查 | 实测结果 |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` | 通过。新增锁定自托管离线字体 `@fontsource-variable/instrument-sans@5.3.0` 与 `@fontsource/ibm-plex-mono@5.3.0`，零 peer 冲突 |
| `@psyduck/seo` 与双主题设计体系 | 扩展 `createPageMetadata`、Canonical/OG/Twitter 及 `WebSite`/`Person`/`ProfilePage`/`CreativeWork`/`Article`/`BreadcrumbList` JSON-LD 构造器；`packages/ui` 新增 `[data-theme="dark"]` 与 `[data-theme="light"]` 完整令牌，`/admin` 通过 `data-admin-surface` 独立锁定暗色工作台 |
| `apps/web` Next.js 16.5 生产构建 | 通过（Turbopack 编译与 TypeScript 检查均通过），`/`、`/about`、`/resume`、`/contact`、`/sitemap.xml`、`/robots.txt` 为 ISR（5m），`/projects`、`/blog` 及详情页支持按需 SSR/ISR，并实现 HMAC-SHA256 验签的 `/api/internal/revalidate` 标签失效接口 |
| Playwright 全栈前台端到端测试（`tests/e2e/public-site.spec.ts`，真实 PostgreSQL 18.7 + 编译版 API + 编译版 Web） | 3/3 用例全部通过（11.9s）：覆盖 8 个独立公开 URL 真实数据渲染、HMAC 签名 ISR 刷新、项目多图灯箱与视频、博客服务端代码语法高亮与目录锚点、关联文章、分类/标签 URL 筛选与 `noindex, follow`、真实 PDF 简历下载（`200` + `Accept-Ranges` + `X-Robots-Tag: noindex`）、真实联系表单提交流水线与库内验证、`/sitemap.xml` 与 `/robots.txt`、390px 移动抽屉导航与全站零溢出，以及禁用 JavaScript 下的完整服务端可读性 |
| Playwright 生产冒烟测试（`playwright.config.ts`） | 8/8 冒烟用例全部通过（桌面 Chromium 与移动 Pixel 7），验证独立模式 200 渲染、同源 API 代理、深浅主题持久化、未知路由/slug 返回真实 404 及无 JS 导航可用 |
| `apps/api` Vitest 单元与真实数据库集成测试 | 4 个测试文件、22/22 项全部通过，无后端回归 |
| `eslint . --max-warnings=0`、`prettier --check .`、全工作区 TypeScript 类型检查与 `git diff --check` | 全部通过，零错误零警告 |
| 留存事项 | 真实 Cloudflare R2 桶、独立发布 outbox worker 与生产域名 HTTPS/Vercel 部署验收留待阶段 5 |

## 2026-12-03 · 阶段 5（高级动画与 3D 交互）

已完成基于 Three.js 0.187.0 + React Three Fiber 9.8.2 + Drei 10.7.9 + GSAP 3.15.1 + ScrollTrigger + `@gsap/react` 2.1.2 的桌面端核心 3D 硬件叙事舞台与全站动效体系，覆盖全部 10 项核心交互（3D 笔记本电脑模型、悬浮微动画、铰链滚动展开、摄像机轨道推进、3 画面平滑屏幕切换、倒角钛金属手机设备展示、笔记本至手机滚动转场、GSAP 项目卡片入场、文字交错入场、GSAP 路由页面过渡），并严格落实按需懒加载、DPR 上限 `1.5`、离开视口/页面自动暂停与释放 WebGL/ScrollTrigger 资源、平板/移动端零 3D 包加载以及 `prefers-reduced-motion` / WebGL 不可用降级。

| 命令或检查 | 实测结果 |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` | 通过。锁定 `three@0.187.0`、`@types/three@0.187.0`、`@react-three/fiber@9.8.2`、`@react-three/drei@10.7.9`、`gsap@3.15.1`、`@gsap/react@2.1.2`，零 peer 冲突 |
| 首屏 3D 懒加载与包隔离检查 | 核对 `apps/web/.next/server/app/index.html` 初始 11 个 JS chunk，包含 `WebGLRenderer`/`ContactShadows` 的数量为 **0**，3D 场景仅在桌面端接近视口且通过 WebGL2 与动效偏好探测后动态导入 |
| `apps/web` Next.js 16.5 生产构建 | 通过（Turbopack 877ms 增量编译 + TypeScript 检查 + 静态生成均通过） |
| Playwright 3D 与 GSAP ScrollTrigger 专项 E2E（`tests/e2e/animations-3d.spec.ts`，真实 PostgreSQL + SwiftShader WebGL2） | **4/4 全部通过**：验证桌面 `1440px` 懒加载 WebGL2 Canvas、`dpr <= 1.5`、GSAP `ScrollTrigger` Pin 5 段滚动同步进度与屏幕切换、路由切换后零 `.pin-spacer` / `<canvas>` 泄漏及返回重建、平板 `768px` 与手机 `390px` 零 WebGL / 零 Pin / 零水平溢出、`prefers-reduced-motion: reduce` 静态降级，以及 WebGL 禁用降级零报错；完成全部 5 段 3D 渲染与平板/移动截图人工视觉验收 |
| Playwright 全栈前台与生产冒烟回归 | `tests/e2e/public-site.spec.ts` **3/3 通过**、`playwright.config.ts` 生产冒烟（桌面 Chrome + Pixel 7）**8/8 通过** |
| 规范、格式与类型门禁 | `eslint . --max-warnings=0`、`prettier --check .`、全工作区 `tsc --noEmit`、`git diff --check` 全部通过 |
| 留存事项 | 真实 Cloudflare R2 对象存储、生产域名 Vercel/VPS HTTPS 联调与发布回滚演练留待最终部署阶段 |

## 2026-12-04 · 阶段 7（生产部署系统）

已完成面向 `Next.js -> Vercel` 与 `Hono -> Docker -> VPS` 的完整生产发布、质量门禁、数据库兼容性预检、备份迁移、冒烟验证、发布通知与回滚系统，严格遵守 `push` 不触发生产发布、仅 `GitHub Release Published`（且非草稿/非预发布、严格匹配 `vX.Y.Z`）触发生产发布、Web 与 API 共享同一发布版本、生产环境拒绝开发凭据与零硬编码 Secrets 等约束，并在独立隔离的本地测试环境完成全链路实测验证（未触碰任何真实生产资源）。

| 命令或检查 | 实测结果 |
| --- | --- |
| 生产环境变量防线与版本头（`apps/api/src/env.ts`、`apps/web/next.config.ts`、`infrastructure/scripts/validate-prod-env.mjs`） | 生产运行时强制拦截开发库密码（`local-psyduck` 等）、低熵/占位密钥、`localhost` Origin、非 HTTPS 上游、误配 `SERVICE_VERSION` / `ADMIN_PASSWORD` / `NEXT_PUBLIC_*`；Web 与 API 统一透出 `X-App-Release` / `X-Service-Version` 版本头 |
| 部署前数据库兼容性检查（`packages/database/src/check-compat.ts`） | 校验 PostgreSQL 主版本 `>= 18`、拦截无 Drizzle 台账的未纳管/push Schema、逐项核对已执行迁移 SHA-256 哈希、阻止非预期降级与乱序迁移时间戳，并支持 `--allow-ahead` 兼容回滚预检 |
| 生产容器、编排、Nginx 与 Vercel 配置（`Dockerfile.api`、`compose.prod.yaml`、`infrastructure/nginx/api.conf`、`vercel.json`、`apps/web/vercel.json`） | 多阶段裁剪镜像内嵌 `APP_VERSION` / OCI 元数据 / Node 原生 `HEALTHCHECK` 与迁移/预检入口；Compose 以非 root 只读文件系统运行且仅绑定 `127.0.0.1`、PostgreSQL 18.7 挂卷 `/var/lib/postgresql` 且无公网端口；关闭 Vercel Git 自动部署 |
| GitHub Actions 工作流（`ci.yml`、`release-deploy.yml`、`rollback.yml`） | 全部通过 YAML 解析、40 位固定 Action Commit SHA 校验与零 `run:` 内联表达式注入检查；`ci.yml` 覆盖 PR/Push 冻结安装、Lint、Typecheck、单测、PostgreSQL 18.7 真库迁移与集成测试、Next.js/Hono 构建、Playwright 冒烟与 Docker 容器构建冒烟；`release-deploy.yml` 仅响应 `release.types: [published]`，**无任何 SSH 私钥依赖**，串行执行标签核验、GHCR 版本/SHA 标签与不可变 Digest 镜像推送、Vercel CLI 分阶段部署前端（`--prod --skip-domain` → 冒烟与签名重验证 → `vercel promote`）及成功/失败自动通知（附服务器一键更新命令）；`rollback.yml` 负责 `workflow_dispatch` 一键回滚 Vercel 前端并输出对应的 VPS 回滚命令 |
| 隔离本地测试环境端到端演练（`vps-update-api.sh` / `vps-rollback-api.sh` + 独立 Compose + PostgreSQL 18.7） | 全部通过：① 拒绝含 `local-psyduck` 与占位密钥的非法 env；② 通过 `deploy.conf` 执行一键更新 `vps-update-api.sh v1.0.0`，自动解析镜像 OCI Revision、完成兼容预检、验证 `pg_dump -Fc` 备份与 SHA-256、正式 Drizzle 迁移、健康检查及 6/6 API 冒烟（并实测 17/17 Web+API 版本一致冒烟与 HMAC 签名重验证）；③ 一键升级 `vps-update-api.sh v1.0.1` 并生成第二份验证备份；④ 拦截非法降级；⑤ 一键回滚 `vps-rollback-api.sh` 自动恢复至 `v1.0.0` 并通过冒烟复验；⑥ 演练完成后已彻底清理临时容器、卷、镜像与目录 |
| 全仓门禁与回归测试 | `eslint . --max-warnings=0`、`prettier --check .`、9 份工作区 `tsc --noEmit`、`apps/api` Vitest **6 个文件 33/33 通过**（含真库 `checkDatabaseCompatibility`、环境变量守卫与脚本/无 SSH 门禁测试）、Playwright 生产冒烟 **8/8 通过** |
| 待用户授权与配置项 | GitHub `production` 仅需配置 Vercel 凭据（`VERCEL_TOKEN`/`ORG_ID`/`PROJECT_ID`）、`REVALIDATE_SECRET`、域名变量与可选通知 Webhook（无需 VPS SSH 密钥）；VPS 侧按 `deploy.conf.example`、`.env.api.production.example` 与 `api.conf` 一次性准备后，日常直接运行 `vps-update-api.sh` / `vps-rollback-api.sh` |
