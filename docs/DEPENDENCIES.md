# 依赖版本与兼容性核验

核验日期为 2026-12-03（北京时间）。以下是从上游发布页和 npm Registry 的版本、发布时间、engines 与 peerDependencies 核对得到的阶段 1 候选。版本元数据可用于筛除不兼容组合，应用构建与部署仍需用实际工作区验证。本机默认 Node 20.19.2、pnpm 10.26.2 与候选版本不同，阶段 1 配置并复核安装入口。

| 范围 | 候选版本 | 兼容性依据 |
| --- | --- | --- |
| Node、类型 | Node `24.23.0` LTS、`@types/node 24.19.4` | 同一 Node 主版本用于本地、CI、Docker 与 Vercel。Vercel 托管 `24.x` 的具体补丁由平台选择。Node 当前另有 26 LTS，优先使用已核实可部署的 24 LTS。 [Node 24.23.0](https://nodejs.org/en/blog/release/v24.23.0) · [Vercel Node](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) |
| Monorepo | pnpm `12.26.0`、Turborepo `2.11.13` | pnpm Registry `latest` 当时为 12.25.1，12.26.0 已发布为正式版本。固定 `packageManager` 并保留常规 YAML lockfile。验证 Vercel 安装器和 Turbo pruned lockfile。 [pnpm 12.26.0](https://pnpm.io/blog/releases/12.26.0) · [Turbo 发布](https://github.com/vercel/turborepo/releases) |
| Next 与 React | Next `16.5.0`、React/React DOM `19.3.1`、React 类型 `19.3.3` / DOM 类型 `19.3.0` | Next 的 Node/React 范围覆盖候选。统一 UI、Refine 与 Three.js 渲染链的 React 实例。 [Next 包元数据](https://registry.npmjs.org/next/16.5.0) |
| TypeScript 与 ESLint | TypeScript `6.0.3`、ESLint `10.16.0`、typescript-eslint `8.74.0`、`@next/eslint-plugin-next 16.5.0`、React Hooks 插件 `7.1.1` | TypeScript 7.0.2 已发布。现有 typescript-eslint 的编译器 API 范围为 `<6.1.0`。采用单一 TS 6.0 稳定线，ESLint 使用 flat config、TypeScript 规则、React Hooks 和 Next Core Web Vitals 规则。 [typescript-eslint 支持范围](https://typescript-eslint.io/users/dependency-versions/) · [Next 集成方式](https://nextjs.org/docs/app/api-reference/config/eslint) |
| UI | Tailwind CSS 与 `@tailwindcss/postcss 4.3.5`、PostCSS `8.5.34`、shadcn CLI `4.23.1` | 共享组件源代码纳入 workspace。生成时核对组件引入的组件库、类名合并及图标依赖，再进入 lockfile。 [shadcn Monorepo](https://ui.shadcn.com/docs/monorepo) |
| 管理后台 | `@refinedev/core 5.0.12`、`@refinedev/nextjs-router 7.0.5`、`@refinedev/react-hook-form 5.0.4`、TanStack Query `5.108.4`、React Hook Form `7.92.0` | Refine 接受 React 19 与 Query 5，表单适配器接受 RHF 7。App Router 的实际资源导航、表单和会话刷新用集成样例验证。 [Refine Core 元数据](https://registry.npmjs.org/@refinedev%2fcore/5.0.12) |
| 富文本 | TipTap `3.35.1` | `@tiptap/react`、StarterKit、Core 和 PM 使用同一版本。配置客户端初始化与受控静态渲染。 [TipTap Next.js 集成](https://tiptap.dev/docs/editor/getting-started/install/nextjs) |
| API 与契约 | Hono `4.13.23`、`@hono/node-server 2.1.11`、`@hono/zod-openapi 1.6.3`、Zod `4.6.7` | OpenAPI 包要求 Hono ≥4.10、Zod 4。Zod schema、OpenAPI 生成和 Hono RPC 类型出口一起验证。 [Hono OpenAPI 包元数据](https://registry.npmjs.org/@hono%2fzod-openapi/1.6.3) |
| PostgreSQL 与 ORM | PostgreSQL `18.7`、Drizzle ORM `0.45.4`、Drizzle Kit `0.31.11`、`pg 8.23.1` | PostgreSQL 19.0 已发布。首发使用有维护的 18 分支当前补丁作为统一开发和生产线，完成存储及恢复验证后再讨论主版本迁移。 [PostgreSQL 支持表](https://www.postgresql.org/support/versioning/) |
| 认证 | Better Auth `1.7.29`。Drizzle 适配器按同版本 | Better Auth 接受 Next 16、React 19、pg 8、Drizzle ORM 0.45 与 Drizzle Kit 0.31 的候选版本。实际生成认证 schema，并以相同版本迁移。 [Better Auth 元数据](https://registry.npmjs.org/better-auth/1.7.29) |
| 3D 与动画 | Three.js 与类型 `0.187.0`、R3F `9.8.2`、Drei `10.7.9`、GSAP `3.15.1`、`@gsap/react 2.1.2` | R3F 9.8.2 要求 React/DOM `>=19 <19.4`，候选符合。Drei 10 覆盖 R3F 9 和 Three.js 候选。ScrollTrigger 随 GSAP。 [R3F 元数据](https://registry.npmjs.org/@react-three%2ffiber/9.8.2) · [Drei 元数据](https://registry.npmjs.org/@react-three%2fdrei/10.7.9) |
| 对象存储 | AWS SDK `@aws-sdk/client-s3` 和 `@aws-sdk/s3-request-presigner 3.1184.0` | R2 使用 S3 API 域名和 SigV4 预签名 PUT。开发默认本地文件适配器。受保护集成环境验证真 R2。 [R2 预签名约束](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) |
| 测试 | Vitest `5.1.2`、Vite `8.4.1`、jsdom `31.0.1`、Playwright `1.65.2`、Testing Library React `16.3.3` / DOM `10.4.2`、axe-core `4.14.1`、Lighthouse `13.7.0` | Node 24.23.0 落在上述 engines 范围内。Playwright 与浏览器按同一版本安装。Vitest 接受所列 Vite 版本，需构建验证。 [Vitest 元数据](https://registry.npmjs.org/vitest/5.1.2) · [Playwright 元数据](https://registry.npmjs.org/@playwright%2ftest/1.65.2) |
| 发布 | Vercel CLI `68.4.0` | Node 24 满足 CLI 要求。验证 CLI 候选发布、指定项目、域名提升和回滚。 [Vercel CLI](https://vercel.com/docs/cli) |

## 实施前的兼容性门槛

1. Vercel 默认按 lockfile 推断 pnpm 版本，其文档建议用 Corepack 按 `packageManager` 固定版本。先验证 Corepack 能在 Vercel 构建日志显示相同版本，并在 Docker、CI 验证完整及裁剪后的冻结安装。若托管推断失败，显式使用同一个 pnpm 版本执行安装与构建。如遇锁文件解析问题，再评估单文档 YAML 或经验证的同栈版本并更新 ADR。 [Vercel 包管理器](https://vercel.com/docs/package-managers) · [Turbo prune](https://turborepo.dev/docs/reference/prune)
2. Next 文档给出了 TypeScript 7 + 6 并行的接入方案，纯 TypeScript 7 仍会使其 ESLint 配置加载失败。现阶段采用 TS 6.0.3，确认 `tsc` 与 ESLint 使用同一个 TS API。ESLint 9 已停维护，选 ESLint 10。Next 聚合 ESLint 配置声明支持 10，但部分捆绑插件的注册表 peer 仍止于 9，阶段 1 用官方 Next 插件组合明确的 flat config，验证所有实际安装的 peer、核心规则和 TypeScript 检查。 [Next ESLint 的 TypeScript 7 说明](https://nextjs.org/docs/app/api-reference/config/eslint#with-typescript-7) · [ESLint 支持状态](https://eslint.org/version-support/)
3. 用最小应用验证 Refine 资源导航、TipTap 编辑器挂载、R3F Canvas 构建、GSAP 清理和 Hono RPC 类型生成。锁定经过验证的实际依赖，记录包管理器日志、构建和 peer 结果。
4. 重新核对开工时的正式版本、安全补丁和关联 peer 范围。固定生产镜像 digest、CI 外部 actions 的 commit SHA 和每个环境的 Node/pnpm 入口。新组件或工具纳入 lockfile 前，同样记录用途及版本。MinIO 上游社区仓库已归档，开发基线采用简报允许的本地文件存储。 [MinIO 上游仓库](https://github.com/minio/minio)
