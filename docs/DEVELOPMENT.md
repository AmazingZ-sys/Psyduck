# 开发流程与分阶段验收

## 里程碑

阶段按顺序验收。每阶段结束运行适用质量门禁，修复失败再进入下一阶段。缺少后续阶段才能提供的生产凭据时，使用隔离环境完成可独立执行的验证并记录未完成的生产验收。

| 阶段 | 交付物 | 验收标准 |
| --- | --- | --- |
| 0 · 需求与设计 | 中文设计文档、ER、API 接口、CI/CD 和验收计划、ADR、内容证据、进度记录 | 所有简报主题均能定位到设计，跨文档路由/生命周期一致，兼容性问题和仍需验证项可定位。用户确认后进入阶段 1 |
| 1 · Monorepo 工程初始化 | 锁定 pnpm/Turborepo、Next/Hono 应用、全部共享包、开发配置、环境模板、健康探针、基础 CI | 冻结安装、lint、typecheck、格式检查、测试和构建通过。验证两个应用联合与独立启动，并通过 Next 同源代理访问 Hono |
| 2 · 内容发布纵切 | Better Auth、角色校验、最低可用权限管理、迁移与 seed、资料/工作/技能/项目 CRUD、状态机和审计、公开首页和项目页、缓存 outbox | 新库由 SQL 迁移生成，真实数据库可执行登录、草稿编辑、预览、发布、二次编辑、归档。未授权数据不可读取。网站以 Hono 内容渲染，OpenAPI 与请求结果一致 |
| 3 · 页面与 CMS 完整交付 | 关于、作品列表、博客、简历、联系页与管理模块。TipTap、媒体库、分类标签、独立 SEO、全局设置、消息和管理员操作 | 公开页面、CMS、内容关联、上传校验、PDF、文章目录/高亮、联系表单等均走真实服务。管理员操作和内容状态可追溯。通过桌面与移动 E2E |
| 4 · 动画、SEO/GEO 和发布内容 | 原创笔记本/手机、渐进式加载和静态海报。动态 metadata、sitemap、robots、JSON-LD。获准首批内容 | 首屏无 3D 依赖，桌面滚动与移动降级通过视觉和可访问性检查。Lighthouse 和正文可索引检查达标。每个公开案例均有证据与公开授权记录 |
| 5 · 环境和发布闭环 | Docker/GHCR、正式 Release 工作流、预发布与生产运行说明、备份及回滚结果 | 隔离环境跑一遍正式发布和故障恢复。配置好实际基础设施后，正式 Release 完成迁移、健康检查、Vercel 提升与通知，保留发布及恢复证据 |

## 工程约定

- 代码使用 TypeScript，文档用中文，数据库标识英文，HTTP 接口版本化并以 OpenAPI 描述。
- 根目录维护唯一 pnpm workspace 与 lockfile。内部包用 `workspace:*`，仅公开稳定入口。pnpm 版本与 Node 版本分别锁定，CI 和容器验证冻结安装。版本候选与阻断条件见[依赖核验](DEPENDENCIES.md)。
- 根任务 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm test:e2e` 由 Turbo 或专用入口执行。缓存仅覆盖纯任务及明确产物，集成/端到端、迁移和部署不复用缓存结果。
- Turbo 描述构建依赖顺序、输出及环境输入。Next 的 `.next/**` 排除本地缓存目录，Hono 编译产物与 OpenAPI 在命名明确的输出目录。Vercel 需要整个 Workspace，API Docker 需要裁剪后的完整图。
- Schema 变更随 PR 提交 SQL migration 和 schema 快照，审查约束、索引与数据回填。测试覆盖空库和上一版本升级。设计调整先说明影响和验证点，再记录 ADR。
- Demo 或测试夹具使用合成数据，env 仅示例值。真实内容通过 CMS 或经过确认的导入准备为草稿。生产管理员通过单独的一次性受控流程初始化。
- 开发闭环按功能切分为 API 合约与数据、后台操作、公开读取和联动验收。业务逻辑按域分模块，管理和公开查询复用领域能力并选择各自 DTO。

## 工具和目录

切换到 `.nvmrc` 中的 Node.js 24.23.0。安装 `packageManager` 固定的 pnpm 12.26.0。使用 nvm 时，从仓库根目录运行下列命令。

```bash
nvm install
nvm use
npm install --global pnpm@12.26.0
pnpm install --frozen-lockfile
```

`apps/web` 是 Next.js App Router，`apps/api` 是独立 Hono/Node.js 进程。`packages/` 包含 `database`、`contracts`、`api-client`、`ui`、`seo`、`config`、`utils`。跨包通过 `@psyduck/*` 的 package exports 和 `workspace:*` 依赖访问。Web 内部用 `@/*` 指向应用根目录。API 客户端只导入 Hono 路由类型，其运行时只使用 Hono 客户端。TypeScript、ESLint 配置从 `@psyduck/config` 共享，Prettier 从仓库根应用。

## 本地启动和环境变量

```bash
pnpm dev       # 同时运行 Web 和 API
pnpm dev:web   # 仅启动 Web
pnpm dev:api   # 仅启动 API
```

默认可直接启动。Web 使用 `http://localhost:3000`，API 使用 `http://127.0.0.1:4000`。修改默认值时参考根目录的 [环境变量模板](../.env.example)，按变量归属填入应用目录。应用读取进程环境时，直接传入的环境变量优先。

| 变量 | 文件 | 用途 |
| --- | --- | --- |
| `API_ORIGIN` | `apps/web/.env.local` | Next rewrite 上游的 HTTP(S) origin。默认 `http://127.0.0.1:4000`。生产构建前设置，修改后重新构建 |
| `API_HOST`、`API_PORT` | `apps/api/.env` | Hono 监听地址和端口，默认 `127.0.0.1:4000` |
| `DATABASE_URL` | `apps/api/.env` | 可选 PostgreSQL 连接字符串，仅 API 读取 |

Web 首页可先独立打开，点击检查连接时通过同源 `GET /api/v1/public/status` 访问 API。Next 仅代理 `/api/auth/*`、`/api/v1/public/*` 和 `/api/v1/admin/*`。本阶段的版本化接口还提供 `/api/v1/public/openapi.json`，用于核对基础 API 契约。

- `GET /healthz` 仅检查 API 进程。
- `GET /readyz` 在未配置数据库时返回 `ready` 与 `database: disabled`。配置数据库后执行真实 PostgreSQL 查询，连通时返回 `connected`，连接失败时返回 503。Schema 版本探针随首批正式迁移接入。
- 运行 `pnpm build` 后，可分别执行 `pnpm --filter @psyduck/web start` 和 `pnpm --filter @psyduck/api start` 启动各自的生产构建。

## 可选数据库和 API 容器

```bash
docker compose -f infrastructure/docker/compose.dev.yaml up -d --wait
DATABASE_URL=postgresql://psyduck:local-psyduck@127.0.0.1:5432/psyduck pnpm dev:api
```

Compose 的凭据与命令仅用于本地数据库。使用 `POSTGRES_DEV_PORT` 修改宿主机端口时同步调整连接字符串。停止数据库用 `docker compose -f infrastructure/docker/compose.dev.yaml down`。

```bash
docker build -f infrastructure/docker/Dockerfile.api -t psyduck-api:local .
docker run --rm -p 127.0.0.1:4000:4000 psyduck-api:local
```

API 镜像基于裁剪后的工作区构建，以非 root 用户执行已编译的 Node 入口。容器内监听 `0.0.0.0:4000`。

## 本地验证和 CI

```bash
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Vitest 检查 Hono 探针与 OpenAPI 契约。Playwright 启动两个真实生产进程，验证桌面和手机视口的首页、API 探针及代理请求。默认 E2E 使用 `pnpm build` 时的本地 `API_ORIGIN`，请先释放该端口。`.github/workflows/ci.yml` 在 push/PR 上复用上述检查并上传 Playwright 产物。运行结果和当前限制见[进度记录](PROGRESS.md)。

Better Auth 登录、内容 CMS、正式业务迁移、受保护环境与 Vercel 联调按后续交付计划验证。当前验收覆盖工程基础及可独立运行的两个入口。

## 进度维护

每次有实质进展时更新 [PROGRESS.md](PROGRESS.md)，包含日期、阶段、已完成项、验证命令及结果、风险或阻塞和下一步。部署日志、测试证据和事故记录链接到受控位置。公开进度只记录允许公开的证据摘要。
