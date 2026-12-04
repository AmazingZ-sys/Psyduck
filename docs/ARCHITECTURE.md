# 总体架构

本文记录阶段 0 的设计。阶段 1 从获得确认后开始，当前状态见 [进度记录](PROGRESS.md)。

## 系统边界

```mermaid
flowchart LR
    Visitor["访客 / 搜索爬虫"] --> Next["Vercel · Next.js 前台与 CMS"]
    Admin["站点管理员"] --> Next
    Next -->|"公开直读 / 同源规则转发"| Nginx["VPS · Nginx / TLS"]
    Nginx --> API["独立 Hono API · Node.js"]
    API --> DB[("PostgreSQL · 内容 / 会话 / 操作日志")]
    API --> R2[("S3 兼容对象存储 · R2")]
    Admin -->|"短期 PUT · 暂存区"| R2
    Worker["同镜像独立进程 · 发布队列"] --> DB
    Worker -->|"签名重验证请求"| Next
```

| 项目 | 职责 | 边界 |
| --- | --- | --- |
| Next.js App Router、React、Tailwind CSS、shadcn/ui | RSC 生成可索引 HTML，按路由应用 SSG、ISR 或 SSR | 公开数据通过 Hono 获取。React 客户端组件处理交互，Next Route Handler 提供重验证等 Web 基础设施 |
| Refine、TanStack Query、React Hook Form、TipTap | 后台列表、表单、后台路由及富文本编辑 | Refine 的 data provider 适配 REST，沿用 Refine 的 Query Client。TipTap 在后台编辑器客户端加载 |
| Hono、Node.js、Zod、OpenAPI | 认证、公开查询、管理命令、输入校验、健康检查、API 文档 | 独立进程、镜像与测试入口。公开 DTO 在服务端显式选取字段 |
| PostgreSQL、Drizzle | 持久化版本、事务、一致性和可恢复迁移 | Hono 和发布队列访问数据库。Next 构建和运行环境无需数据库凭据 |
| Better Auth | 独立认证路由、HttpOnly 会话及退出 | Hono 读取最新账户权限，角色决策集中在服务端。登录路径与标准业务 API 独立 |
| Three.js、React Three Fiber、Drei、GSAP ScrollTrigger | 延迟加载设备模型和滚动序列 | 视觉层读取已发布数据，内容与主导航由 HTML 承载。方案见 [动画设计](ANIMATION.md) |
| S3 协议、Cloudflare R2 | 暂存上传，提供已批准的展示文件 | 对象桶保持私有，授权下载由 API 根据内容引用判断。离线开发与 PR 使用本地存储适配器，受保护集成环境用真实 R2 |
| pnpm Workspace、Turborepo、TypeScript | 统一依赖、构建、测试和声明产物 | 使用同一 lockfile。依赖基线和兼容验证见 [开发说明](DEVELOPMENT.md) |

Node 24 LTS 作为拟定本地、CI、Docker 和 Vercel 的统一基线。实际兼容由阶段 1 用锁定依赖验证。 [Node.js 发布状态](https://nodejs.org/en/about/previous-releases)、[Hono Node.js 指南](https://hono.dev/docs/getting-started/nodejs)

## Monorepo 目录

```text
apps/
  web/
    app/                   # (public)、admin、metadata、重验证 Route Handler
    features/              # 页面与后台业务界面、三维场景
    lib/server/            # server-only API 访问、缓存、授权调用
  api/
    src/routes/            # public、admin、auth、health
    src/services/          # 内容、发布、媒体、联系、授权
    src/storage/           # S3 兼容对象存储适配
    src/worker/            # 独立启动的事件派发入口
packages/
  database/                # Drizzle schema、客户端、迁移与 seed
  contracts/               # Zod 模型、响应 DTO 和错误契约
  api-client/              # hc()、错误归一化、服务端与浏览器传输入口
  ui/                      # shadcn/ui 源组件及共享 tokens
  seo/                     # 元数据和 JSON-LD 映射
  config/                  # TypeScript、ESLint 共享配置
  utils/                   # 实际被复用的纯函数
infrastructure/
  docker/
  nginx/
  scripts/
docs/
.github/workflows/
```

- `web` 依赖 `api-client`、`contracts`、`ui`、`seo` 和共享配置。公开 RSC 使用服务端 API 客户端，Refine 使用同源浏览器客户端。数据库、存储及认证实现文件仅供 Hono 和 worker 调用。
- `api` 依赖 `contracts` 与 `database`，通过独立的类型入口导出已组装的 `AppType`。`api-client` 通过 `import type` 获取路由类型。pnpm 任务图中的 API 类型构建发生在 `api-client` 的类型检查前，两端共享 `strict` 配置和同版本 Hono。验证客户端产物无 API 运行时。 [Hono RPC 指南](https://hono.dev/docs/guides/rpc)
- Zod DTO 和请求校验由 `contracts` 提供，路由方法、状态和 OpenAPI 元信息由 Hono 注册。OpenAPI 是外部集成契约，Hono RPC 提供仓库内 TypeScript 推断。 [Hono Zod OpenAPI 示例](https://hono.dev/examples/zod-openapi)

## 访问路径

| 调用方 | 请求路径 | 目标 |
| --- | --- | --- |
| 浏览器 | `/api/auth/*`、`/api/v1/{public,admin}/*` | Next 外部 rewrite 代理到固定 HTTPS API 源站。验收需检查方法、正文、状态与各条 `Set-Cookie` |
| 前台 Server Component | `API_ORIGIN/api/v1/public/*` | Hono 匿名接口，排除浏览器 Cookie，使用 Next Data Cache 管理必要缓存 |
| 后台 SSR | `API_ORIGIN/api/v1/admin/session` 及预览接口 | 仅转发允许的 Better Auth 会话 Cookie 到固定目标，服务端验证角色，全程 `no-store` |
| 队列派发进程 | `WEB_ORIGIN/api/internal/revalidate` | Next Route Handler 验证 HMAC 后刷新元数据、页面和数据缓存 |
| 发布探针 | Hono `/healthz`、`/readyz` | 进程可用性、短超时数据库连接与 schema 版本状态 |

外部转发规则只匹配三个前缀，给 `/api/internal/revalidate` 保留 Next 本地路由。API 直连与同源转发均实施独立权限检查。生产和隔离预发布分别配置明确的认证 origin。登录、续期、退出、禁用角色及 Cookie 属性须通过预发布真实 HTTPS 链路验收。 [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites)、[Vercel rewrites](https://vercel.com/docs/routing/rewrites)、[Better Auth 配置](https://better-auth.com/docs/reference/options)

## 渲染与发布一致性

| 内容 | 策略 | 失效 |
| --- | --- | --- |
| 固定布局和路由结构 | SSG，构建可离线生成基础界面 | 随 Web 发布 |
| 首页、关于、简历、公开列表与详情、站点地图 | ISR。部署能到达该环境 API 时可预生成部分已发布路由，其余按需生成 | 服务端 fetch 使用语义 tag，拟定时间回退 300 秒，另有发布事件 |
| 博客筛选等含搜索参数的公开视图 | SSR，使用白名单参数与受控结果数，canonical 见 [SEO/GEO](SEO-GEO.md) | 内容由当前公开指针决定 |
| 管理、草稿预览、校验反馈 | SSR 和客户端交互，`private, no-store` | 每次校验权限，后台仅更新本次资源的查询 |

流程在同一事务更新公开版本指针、写入审计日志与 outbox。worker 认领事件后异步向 Next 发签名请求，失败按退避重试，成功持久化状态，积压达到阈值触发告警。Hono 对已归档资源从事务提交起返回 404。Next 收到通知后用 `revalidateTag(tag, { expire: 0 })` 过期服务端缓存，通过 `revalidatePath` 覆盖新发布、归档和旧路径缓存的页面或 404。已打开页面需重新请求才会更新。300 秒是时间驱动的重新验证间隔，源站故障时无法作为撤回时效保证，故仅把完成审核的资料放入 ISR。紧急下架须显式失效并验证实际页面。 [Next.js revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag)

失效维度由 Next 根据校验过的事件类型映射，派发方提供实体类型和 slug，不直接控制路径。

| 事件 | 标签 | 需要检查的路径 |
| --- | --- | --- |
| 个人资料、工作经历、技能 | `profile`、`experiences` 或 `skills` | `/`、`/about`、`/resume`、`/contact`。含作者信息的博客列表、详情及元数据 fetch 同时使用 `profile`，资料更新时验证这些页面 |
| 项目发布或撤下 | `projects`、`project:<slug>`、`sitemap` | `/`、`/projects`、`/projects/<slug>`、`/resume`、`/sitemap.xml` |
| 文章发布或撤下 | `posts`、`post:<slug>`、`sitemap` | `/`、`/blog`、文章详情和 `/sitemap.xml` |
| 分类与标签发布或撤下 | `taxonomy`、`posts`、`projects` | 项目、博客索引和关联详情。详情中的分类查询同时加 `taxonomy` |
| 站点设置 | `settings`、`sitemap` | 重验证站点布局与导航、`/sitemap.xml`、`/robots.txt` 和受影响的 metadata。切换 `siteIndexable` 时检查所有公开页面的 robots 标签 |

## 运行与故障隔离

- 前台公开读与后台写使用不同路由、不同 DTO。事件派发暂时不可用时可继续保存草稿和发布，后台以事件状态展示同步进度。
- Hono 将请求 ID、耗时、状态和服务版本写入结构化日志。发布与 worker 共用事件 ID，监控追踪失败数、最旧未交付事件、数据库池排队和媒体校验失败。
- 联系表单超过限流返回通用错误。已发布数据不存在返回 404，API 不可用映射到 503 或前台错误边界，以免把故障误判成页面消失。
- API、数据库、队列和对象存储故障及恢复的具体检查见 [部署](DEPLOYMENT.md) 和 [测试](TESTING.md)。
