# 容器、CI/CD 与生产运维

## 环境

| 环境 | Web | API、数据、媒体 | 发布和访问 |
| --- | --- | --- | --- |
| 本地 | Next.js 开发进程 | Hono 开发进程、Compose PostgreSQL 和本地文件适配器 | 用本地 rewrite 转发 Web 同源请求，使用本地测试管理员 |
| CI | 发布构建、Playwright 启动的 Web | 临时 PostgreSQL、每次作业独立的本地媒体目录、同次构建的 API | 迁移后写入少量确定性测试数据，整套环境在作业后销毁 |
| 预发布 | 独立 Vercel 项目和稳定测试域名 | 独立 API、DB、R2 桶、凭据及回调 | 登录保护和 noindex。以候选版验收完整登录、发布、归档及回滚 |
| 生产 | Vercel，`https://<web-domain>` | VPS Docker、PostgreSQL、私有 R2，使用 `https://<api-domain>` 作为代理上游 | GitHub 正式 Release 发布。真实域名、机型和组织权限待配置 |

Web/Vercel 的对外源与 Better Auth 基础 URL 一致。Vercel 的构建要使用环境内的 API origin，且允许在公开 API 暂不可达时完成 [架构](ARCHITECTURE.md)所定义的按需生成构建。管理端和公开 Web 可经 TLS 访问 API。仅 API 容器通过私有网络访问数据库。Nginx 终结 TLS，固定受信代理链、请求体限制和转发头，保留 Web 域的 Origin 供服务端验证。生产 DB 无公网上的数据库监听。

## 容器和配置

- 从仓库根构建，对 API 工作区执行 `turbo prune <API 工作区名> --docker`，用裁剪 lockfile 安装依赖和构建，运行层保留编译产物、生产依赖、迁移及入口命令。固定 Node 24 基础镜像的补丁与 digest，以非 root 用户运行。迁移工具及 SQL 必须在实际交付镜像内可运行。发布前验证镜像能在 VPS 架构启动。 [Turborepo prune](https://turborepo.dev/docs/reference/prune)
- API 服务、outbox worker 和一次性迁移服务共用同一个镜像 digest，分别执行服务入口。Worker 具有持久事件重试和独立告警。Compose 通过本机代理联通 API，无数据库迁移的隐式启动副作用。
- `/healthz` 检查进程活性。`/readyz` 有短超时的 DB、所需迁移版本和连接可用性检查。发布冒烟还验证公开读取、媒体可访问、数据库版本一致、worker 未阻塞。S3/R2 探测与告警独立记录。
- 使用镜像标签 `vX.Y.Z` 和 Git SHA 便于查找，运行时以 digest 选镜像。为每次已验收发布保存 tag、SHA、镜像 digest、Vercel deployment ID、迁移版本和备份编号，保留至少最近三次已验收发布的运行材料。

| 配置位置 | 内容 |
| --- | --- |
| Web 构建与服务端 | 公开站点源、API 上游地址、按 worker 与发布作用域区分的重验证密钥和 key ID。签名密钥只在服务端环境，避免 `NEXT_PUBLIC_` |
| API 和 worker | 规范 Web 源、数据库运行角色、Better Auth secret、R2 桶与权限凭据、重验证地址和密钥 |
| 迁移和备份执行环境 | 分别使用迁移角色和备份角色，锁定生产主机访问。部署前检测前一应用版本兼容性 |
| GitHub production environment | SSH 凭据、已核对的 known_hosts、Vercel CLI 凭据、运维重验证密钥、组织/项目标识与发布通知凭据，按作业最小授权 |
| VPS 拉取 GHCR | 私有包只读凭据或等价只读身份。与发布 job 的写入身份分离 |

开发和 CI 使用各自的最小权限账号。Git 仅保留占位环境变量模板。Vercel 生产和预发布项目关闭 Git 自动部署，生产仅由 Release workflow 驱动。受保护的预发布回调和部署冒烟通过 Vercel 提供的自动化鉴权，使用项目级 `x-vercel-protection-bypass` 请求头，只配置在 worker 和 CI 端。应用层签名、会话和权限校验仍照常执行。 [Vercel Git 配置](https://vercel.com/docs/project-configuration/git-configuration) · [Vercel 自动化访问](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation)

## Actions 工作流

### `ci.yml`

`push` 和 `pull_request` 运行冻结安装、ESLint、TypeScript、Vitest、Hono API 集成、OpenAPI 生成与契约核对、Next/Hono build、Docker Build Test、Playwright 和 SEO 测试。分支保护将这些状态设为合并要求。PR 作业仅使用临时测试配置，禁止生产凭据和 registry 写权限。

### `release-deploy.yml`

触发使用 `release.types: [published]`。生产 job 筛选正式发布（`prerelease == false`）及 `v<major>.<minor>.<patch>` tag。验证 tag 指向受保护主线已通过 CI 的提交，并显式 checkout tag 后重新跑完整质量门禁。固定第三方 action 的已审查提交 SHA。GitHub 的 `published` 也会涵盖预发布，因此生产 job 保留显式筛选。 [GitHub Release 事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#release)

```mermaid
flowchart TD
    A["正式 Release published"] --> B["校验并检出 tag，完整测试"]
    B --> C["构建镜像，推送 GHCR，记录 digest"]
    C --> D["生产部署互斥，备份并核验"]
    D --> E["同 digest 一次性运行迁移"]
    E --> F["启动 API 与 worker，等待 readyz 和冒烟"]
    F --> G["Vercel CLI 生成待提升的生产部署"]
    G --> H["检查候选 Web 并提升到生产域名"]
    H --> I["验证生产域名，写发布记录并通知成功"]
    D --> J["发布失败通知与故障记录"]
    E --> J
    F --> K["按故障阶段恢复相容版本"]
    G --> K
    H --> K
    K --> J
```

1. GHCR 构建作业以独立的 `packages: write` 和 `contents: read` 权限发布版本标签与 SHA 标签。记录镜像来源和 digest，部署始终传 digest。 [GitHub 容器镜像发布](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
2. 生产作业使用专用 concurrency group 和 `queue: max`，保留待部署的正式版本。VPS 侧额外持有部署锁，核对当前线上版本和待部署 tag，拒绝非预期降级。生产发布和维护活动共用同一主机锁。CI 确认队列设置，并在因队列上限取消时保留可追踪状态。 [GitHub Actions 并发控制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
3. 通过 SSH 启动受控部署脚本，完成磁盘、权限和数据库兼容预检，生成并校验备份，拉取候选镜像后运行一次 `drizzle-kit migrate` 等价的正式迁移入口。部署日志记录迁移结果。生产权限和 CI 脚本禁止 `drizzle-kit push`。
4. 更新 API 和 worker，等待健康检查及旧 Web 的公开读取通过。此时新的 API 必须兼容当前线上 Web。若维护预算要求低中断，使用两个 API 槽经 Nginx 切换，迁移仍需支持相邻版本。
5. 从同一 tag 使用固定 Vercel CLI 生成 staged production deployment，优先采用 `vercel deploy --prod --skip-domain`。在候选部署域名发送签名重验证，并冒烟检查基础正文、资源及 metadata。真实登录和同源 Cookie 测试在具备规范域名的预发布环境执行。候选通过后用 `vercel promote <deployment-url>` 切换生产域名，随后刷新站点级缓存及受影响的详情路径。对照当前 Hono 已发布数据检查规范域名上的首页、典型项目、已归档详情的 404、sitemap、robots、HTTPS 和管理端未登录边界。提升请求超时时先查询实际生产域指向。阶段 1 验证 Vercel 项目权限、CLI 选项、域名提升及候选访问方式。 [Vercel deploy](https://vercel.com/docs/cli/deploy) · [Vercel promote](https://vercel.com/docs/cli/promote) · [Vercel ISR](https://vercel.com/docs/incremental-static-regeneration)
6. 持久记录 workflow 链接和已生效的版本组合，在配置的团队渠道发送成功或失败状态。失败通知提供故障阶段、环境和运行链接，敏感日志留在受控系统中。workflow 自身保留作业摘要供审计。

## 回滚、备份与演练

| 故障点 | 处置 |
| --- | --- |
| 迁移之前 | 保持已验收发布。修复再重跑同一 tag，核验 digest 与备份记录 |
| 迁移中 | 立即停止应用切换，检查 DB 当前状态和事务结果。事务外步骤须有单独恢复说明，并为重试设置可检测的完成条件 |
| API 已更新，Web 未提升 | 先恢复旧 API/worker digest 或继续兼容运行，取决于故障归因。验证旧 Web 的公开读取 |
| Web 已提升 | 核对上个健康 deployment 的回调密钥和 API 配置，恢复 Vercel 后在兼容窗口内恢复为一对已验收版本。刷新目标部署域名与规范域名的缓存，从当前 API 回读核对上线内容、归档 404 与 sitemap。 [Vercel rollback](https://vercel.com/docs/cli/rollback) |
| 数据无法由相容应用或修复迁移恢复 | 冻结写入、保留故障副本，向隔离 DB 恢复并核对受影响的写入、媒体和权限，再按运维决策切换 |

- 采用 expand/contract 迁移。扩展先上线，双版本兼容通过后再去除旧字段或约束。删除与类型收紧安排在单独发布。迁移中任何不可逆数据变形均需要单独备份和恢复演练。
- 初始目标为数据库 RPO ≤24 小时、RTO ≤2 小时。每日及每次生产迁移前生成加密 `pg_dump -Fc` 备份，验证文件、清单和 hash，写入独立受控存储，保留日备份 30 天。为备份对应 DB 快照生成媒体清单，将其中的不可变对象及校验和复制到独立受控备份存储，保持与 DB 备份相同的可还原窗口。恢复后核对 DB 引用、对象实际字节和校验和。后续按实测目标评估 PostgreSQL PITR。
- 每月在隔离环境用 `pg_restore` 恢复一份近期备份，启动匹配 API，核验内容版本、身份表、对象引用和基本探针，记录所用版本、时间和结果。部署主机磁盘、TLS、可用性、DB 连接、未处理 outbox 和备份年龄设告警。 [PostgreSQL 备份与恢复](https://www.postgresql.org/docs/current/backup.html)

阶段 0 仅设计。域名、VPS、Vercel 项目、GHCR 仓库权限、R2、通知渠道和恢复演练由后续环境配置与交付证据确认。
