# Psyduck · Personal Brand Platform

个人品牌网站的设计工作区。网站规划包含个人主页、项目案例、技术博客、在线简历、联系表单，以及一套可独立运营的内容后台。

工作区目前交付阶段 1 工程基础。Next.js Web 与 Hono API 是两个可独立运行的应用。

## 本地运行

使用 Node.js 24.23.0 和 pnpm 12.26.0，从仓库根目录运行。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

浏览器访问 [Web](http://localhost:3000)，API 健康检查位于 [`/healthz`](http://127.0.0.1:4000/healthz)。端口配置、独立启动、测试和开发数据库见[开发说明](docs/DEVELOPMENT.md)。

## 文档入口

| 任务 | 文档 |
| --- | --- |
| 核对范围、当前进度与阶段验收 | [产品需求](docs/PRD.md) · [执行进度](docs/PROGRESS.md) · [开发计划](docs/DEVELOPMENT.md) · [变更日志](docs/CHANGELOG.md) |
| 审查技术决策、依赖与风险 | [总体架构](docs/ARCHITECTURE.md) · [架构决策与风险](docs/ADR.md) · [依赖核验](docs/DEPENDENCIES.md) |
| 审查数据、接口与安全 | [数据库](docs/DATABASE.md) · [API](docs/API.md) · [安全](docs/SECURITY.md) |
| 审查前台和内容后台 | [前台](docs/FRONTEND.md) · [后台](docs/ADMIN.md) · [动画](docs/ANIMATION.md) · [SEO/GEO](docs/SEO-GEO.md) |
| 在受控工作区审查候选案例与公开边界 | [内容证据](docs/CONTENT-EVIDENCE.md) |
| 审查发布与验收 | [部署](docs/DEPLOYMENT.md) · [测试](docs/TESTING.md) |
