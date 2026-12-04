# API 设计

Hono 独立运行并提供 REST 和 OpenAPI。业务资源按 `/api/v1/public`、`/api/v1/admin` 区分。认证由 Better Auth 自身协议提供。本文中的响应形状是设计契约，阶段 1 开始生成机器可读 OpenAPI，并随功能完善与校验。

## 公共规则

- JSON 使用 camelCase，资源 ID 为 UUID（Better Auth 原生 ID 按其协议），日期采用 ISO 8601，slug 仅接受限定长度的小写 ASCII、数字和单连字符。接口明确声明字段类型、长度、允许的排序和过滤条件。对象 DTO 拒绝未知写入字段。
- 单条成功响应为 `{ "data": { ... } }`，集合为 `{ "data": [...], "pagination": { "page": 1, "pageSize": 12, "total": 0 } }`，二进制、协议路由、无内容和游标接口采用各自定义。公开 DTO 仅投影批准的数据。API 请求关联响应头 `X-Request-Id`。
- 列表默认 `page=1&pageSize=12`，最大 50。后台通用参数为 `q`、`page`、`pageSize`、`sort`、`order`，内容列表可按 `status=draft|published|archived` 与 `hasDraftChanges` 过滤。排序白名单保留 ID 作为稳定的最后排序键，过界或非法参数返回 422。
- `GET` 单条管理资源和成功写入返回强 ETag，例如 `"v7"`。修改、归档、恢复、发布和删除以 `If-Match` 携带已读版本。缺失返回 428，版本冲突返回 412，事务内验证。创建返回 `201 + Location`，删除成功返回 `204`。
- `/api/v1/public/openapi.json` 输出公开契约，`/api/v1/admin/openapi.json` 对 owner 输出管理契约，均由 Hono 已登记路由生成。规范包含各路由的 operationId、完整请求和响应 schema、错误、分页、Cookie 认证以及 If-Match 等头。测试生成并验证产物，样例用演示值。

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "请检查提交的信息",
    "details": [{ "path": "title", "code": "too_small" }],
    "requestId": "01EXAMPLE"
  }
}
```

| 状态 | 应用场景与错误码 |
| --- | --- |
| 400 | JSON 或请求格式无法解析，`BAD_REQUEST` |
| 401 / 403 | 缺少有效会话 `UNAUTHENTICATED`，身份有效但角色或来源不符合 `FORBIDDEN` |
| 404 | 公开资源未知、尚未发布、已归档或已删除，统一 `NOT_FOUND` |
| 409 | 状态不允许、唯一键冲突、活动引用，或幂等键复用且内容变化，`CONFLICT` |
| 412 / 428 | 数据已被更新 `VERSION_CONFLICT`，或缺少版本头 `PRECONDITION_REQUIRED` |
| 413 / 415 | 体积超限 `PAYLOAD_TOO_LARGE`，或不支持实际格式 `UNSUPPORTED_MEDIA_TYPE` |
| 422 | Zod 或发布规则校验失败 `VALIDATION_ERROR`，只暴露 DTO 字段路径 |
| 429 | `RATE_LIMITED`，附 `Retry-After` |
| 500 / 503 | `INTERNAL_ERROR` / `SERVICE_UNAVAILABLE`，内部细节仅用于服务日志 |

OpenAPI 明确列出每个接口可用状态。所有预检均在服务端完成，浏览器的表单提示只负责减少误操作。

## 公开内容

以下路线相对 `/api/v1/public`。除显式列出的输入外，公开接口忽略认证身份，以匿名公开模型读取已发布版本。

| 方法和路由 | 输入 | 响应和约束 |
| --- | --- | --- |
| `GET /profile` | 无 | displayName、headline、bio、portrait、publicEmail、links、resumePdf 可选引用 |
| `GET /experiences` | `page,pageSize` | 机构、职位、年月、公开亮点，近期开头 |
| `GET /skills` | `group,page,pageSize` | 分组、名称、能力描述与排序 |
| `GET /settings` | 无 | 网站名称、description、分享图、联系开关、公开链接、`navigation`、`siteIndexable` |
| `GET /projects` | `category,featured,page,pageSize` | slug、标题、摘要、封面、分类、技术栈，精选优先、公开时间倒序 |
| `GET /projects/{slug}` | slug | 项目详情的公开背景、职责、架构、难点、成果、已审核外链和 SEO |
| `GET /posts` | `category,tag,featured,page,pageSize` | 文章摘要、分类、标签、作者、日期和阅读时间，公开时间倒序 |
| `GET /posts/{slug}` | slug | 文章公开正文、目录所需的标题节点、作者、发布日期和 SEO |
| `GET /posts/{slug}/related` | `limit`，1–6 | 先选共同分类或标签，再按公开时间排序，排除自身 |
| `GET /categories`、`GET /tags` | `scope=project` 或 `scope=post`、`page,pageSize` | 指定类型的公开分类或标签 |
| `GET /sitemap` | `cursor,limit`，limit 1–100 | `kind,slug,lastModified` 与 `nextCursor`，按 `kind,slug` keyset 查询，仅可索引的公开版本 |
| `GET /media/{id}/{variant}` | variant 为 `original`、`display`、`thumbnail` 之一 | 仅 ready、public_eligible 且关联当前公开版本的对象可流式访问。文件类型严格输出，PDF 如支持 Range 则按 HTTP 语义返回 206 或 416 |
| `POST /contact-messages` | `{ name, email, subject, message }` 与 `Idempotency-Key` | 内容入库后 `202`，不回显个人数据。建议限制 name 1–100、email 254、subject 120、message 3000 字符，应用受信来源与限流 |

单例尚未发布返回 404。启用且来源通过校验的联系表单需要使用高熵幂等键。相同键与相同规范化内容的短期重试返回相同 `202`，同键不同内容返回 `409`。Hono API 控制响应缓存，认证、预览、媒体和写入返回 `no-store`。公开 HTML 的 ISR 和标签由 Next 实施。

## 管理 API

以下路线相对 `/api/v1/admin`。全部从 Better Auth 持久会话和 `admin_members` 读取当前权限。`owner` 有全部管理权限，`editor` 管理草稿、预览及上传媒体。直接访问源站执行同样的身份、来源与授权检查。

| 路由 | 方法 | 说明 |
| --- | --- | --- |
| `/session` | GET | 返回有效账户摘要及角色。后台 SSR 使用此接口验证会话 |
| `/dashboard` | GET | 返回该角色可见的项目/文章数量、草稿与发布状态、近期操作和同步聚合。联系消息计数仅 owner |
| `/{resource}` | GET、POST | 通用 resource 为 `experiences,skills,projects,posts,categories,tags`，支持通用列表查询，POST 创建草稿 |
| `/{resource}/{id}` | GET、PATCH、DELETE | 加载草稿及公开版本元信息、保存新草稿版本、删除草稿或已归档条目。PATCH 合并允许的编辑字段并重验全量草稿。媒体/分类引用列表随该字段整体替换 |
| `/{resource}/{id}/preview` | GET | 返回服务端经过权限校验的草稿 DTO 与可用媒体引用，禁止缓存和索引。无草稿时可预览当前公开版本 |
| `/{resource}/{id}/{publish,archive,restore}` | POST | owner 执行生命周期操作，发布需提交经审核的文案和媒体确认。发布、撤下返回 `publishedRevisionId`（撤下为空）、`eventId` 和 `syncStatus`，恢复仅进入草稿 |
| `/profile`、`/settings` | GET、PATCH | 初始化后以单例访问，设置仅 owner。路径追加 `/preview`、`/publish`、`/archive`、`/restore` 复用通用生命周期。仍用个人资料作为作者的文章在线时，归档个人资料返回 `409` |
| `/{projects,posts}/{id}/seo` | GET、PATCH | 获取或编辑当前草稿的 title、description、ogMediaId、indexPolicy，写入新的草稿版本。owner 通过内容发布一并生效 |
| `/media`、`/media/{id}` | GET、GET/PATCH/DELETE | 列表/详情、编辑描述、删除未被使用的资源。允许 owner 审核可公开状态与删除，editor 管理自己的描述，无法标记可公开 |
| `/media/uploads` | POST | 分配短期 PUT URL。输入 `mimeType,sizeBytes,kind`，返回 `mediaId,uploadUrl,headers,expiresAt` |
| `/media/{id}/complete`、`/media/{id}/file` | POST、GET | 完成时验证并固化文件，重复调用返回同一结果。带权限的 `file` 支持预览/下载，使用 `variant` 选择已生成文件 |
| `/contact-messages`、`/contact-messages/{id}` | GET、GET/PATCH/DELETE | owner 查阅、按状态过滤、标记已读或归档、删除，禁止缓存。审计仅保留操作信息 |
| `/audit-logs` | GET | owner 只读，按资源、操作者、事件类型、时间范围分页查询 |
| `/administrators`、`/administrators/{userId}` | GET、PATCH | owner 查看预置管理员、变更角色或停用，阻止丢失最后一个 owner。创建管理员使用部署侧受控命令 |
| `/publication-events/{id}`、`/publication-events/{id}/retry` | GET、POST | owner 核对失效状态与失败原因代码，重试仅对未交付事件生效 |

管理列表的内容 DTO 至少包含 `id,slug,title,status,version,hasDraftChanges,updatedAt`。创建草稿响应示例见下。文章和项目完整字段见 [数据库字段](DATABASE.md)，公开 DTO 去除版本指针、关联数据库 ID、审核笔记和操作人员信息，媒体路由需要的公开 ID 与可显示关联除外。

| 写入对象 | 请求体 |
| --- | --- |
| 条目创建 | `{ slug, title, summary?, payload, body?, taxonomyIds?, media?, sortOrder?, featured? }`。payload 按资源类型校验，media 为 `{ mediaId, purpose, position?, altOverride? }[]`。服务器决定当前状态与版本 |
| 草稿更新 | 创建对象中可编辑字段的子集。首次发布后 slug 固定，后台使用 `If-Match`，旧草稿内容继续可比较 |
| 发布 | `{ reviewConfirmed: true, reviewRef? }`，项目和文章必须提供 1–64 位字母、数字、连字符或下划线的内部审核编号。审计记录 actor、批准的公开修订 ID、审核时间、编号。owner 可通过审计接口查询，公开响应不含编号。需有与 `If-Match` 一致、可发布的草稿 |
| 站点设置 | `{ siteName?, siteDescription?, defaultOgMediaId?, contactFormEnabled?, publicLinks?, navigation?, siteIndexable? }`。`navigation` 为允许的稳定站内路径与自定义纯文本标题数组，路径限 `/`、`/about`、`/projects`、`/blog`、`/resume`、`/contact`。`siteIndexable` 为布尔值，未配置默认 false |
| 归档与恢复 | 空 JSON 对象及 `If-Match`。重复递交保留数据库一致性，前端通过最新详情和事件状态判断原请求是否已成功 |
| SEO 更新 | `{ metaTitle?, metaDescription?, ogMediaId?, indexPolicy? }`，indexPolicy 受限为 `index` 或 `noindex`。值清空后使用项目/文章默认回退，分享图同时维护对应媒体关系 |
| 媒体描述 | `{ altText?, visibility? }`，角色受限。仍有当前公开引用时，更改对外可见性使用发布审核或先撤下引用 |
| 联系消息状态 | `{ status }`，可设置 `read` 或 `archived`。读取与处理操作写入最小审计记录 |
| 管理员权限 | `{ role?, status? }`，按 owner、editor 或 active、disabled 白名单校验。保护最后活跃 owner |

```json
{
  "data": {
    "id": "a35adb0e-0580-43e1-b05d-046ae10bb614",
    "slug": "sample-case",
    "title": "设计示例",
    "status": "draft",
    "version": 1,
    "hasDraftChanges": true
  }
}
```

### 认证、上传和探针

- Better Auth 节点由 Hono 挂载于 `/api/auth/*`，客户端使用其登录、退出与会话协议，公网注册关闭。认证框架和二进制的响应保持各自协议，管理资源使用上述 JSON 契约。 [Better Auth Hono 集成示例](https://hono.dev/examples/better-auth)
- 媒体写入从申请短期 PUT 到完整验证。R2 预签名操作定为 PUT，本地适配器发放短期 token 的 Hono PUT URL，其上传路由仅开发与 PR 环境挂载。上传后调用 complete，服务端按字节、实际类型、长度及策略校验。从已验证字节生成新不可覆盖的最终对象 key，仅完成后可引用。失败的暂存对象有生命周期回收。 [Cloudflare R2 预签名 URL](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- `GET /healthz` 仅检查 Hono 进程存活。`GET /readyz` 拟采用 1 秒查询预算，校验数据库连通和运行版本所需的 schema 迁移。探针分别返回 200 或 503，响应只给出健康状态，内部原因进入脱敏日志。

## 发布事件的 Web 通知

管理发布事务写入 outbox，worker 通过 `POST /api/internal/revalidate` 通知同环境的 Web。主体验签后验证 `eventId,entryKind,slug,action,entryVersion`。`action` 为 `published`、`archived` 或 `removed`，Next 据事件类型计算允许的失效范围。请求体上限为 16 KiB，签名与时间语义见 [安全设计](SECURITY.md)。

- Hono 的内容状态先提交。Next 成功确认时返回 `204`，worker 持久化同步结果。平台下一次请求按最新数据再生成。
- 消息采用至少一次交付。相同事件重复令现有缓存过期，重新读取当前版本，处理器不修改内容或回放旧版本。网络超时后可以安全重试。
- `400/401/403` 等不可恢复配置或校验错误进入人工排查，`429`、`5xx`、超时重试。队列告警跟踪事件 ID、尝试次数与滞留时长。
- 升级与回滚使用同一路由的独立运维事件 `{ eventId, action: "release-refresh" }`。只接受专用发布密钥签名，不接收路径或标签参数。Web 过期公开数据标签并刷新公开布局、详情路径模式、robots 和 sitemap。阶段 1 验证后续访问重新读到当前 Hono 版本。
