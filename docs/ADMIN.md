# 后台 CMS

## 页面与模块

`apps/web` 的 `/admin` 使用 Next.js App Router 独立布局。管理员通过 `/admin/login` 登录，其余页面在服务器端向 Hono 验证活动会话和角色。桌面用侧边导航组织资源，手机可完成查看、审核、发布和联系消息处理。编辑模式使用 shadcn/ui 的表单、对话框、可键盘操作的数据表和媒体选择器。

| 页面 | 功能 | 访问 |
| --- | --- | --- |
| `/admin` | 通过 `GET /api/v1/admin/dashboard` 读取草稿、已发布、归档数量，最近编辑和发布状态 | owner、editor，后端按角色裁剪数据 |
| `/admin/profile` | 个人简介、角色定位、公开联系方式与公开简历 PDF | owner、editor，公开更新由 owner 确认 |
| `/admin/experiences` | 经历列表、编辑组织与岗位、起止时间、公开描述、排序 | owner、editor，公开更新由 owner 确认 |
| `/admin/skills` | 技能分组、条目、展示顺序 | owner、editor，公开更新由 owner 确认 |
| `/admin/projects` | 项目列表、创建、编辑、分类、媒体、SEO、审核、发布与归档 | owner、editor，状态变更由 owner 执行 |
| `/admin/posts` | 博客列表、TipTap 正文、摘要、分类、标签、SEO、审核、发布与归档 | owner、editor，状态变更由 owner 执行 |
| `/admin/categories` 与 `/admin/tags` | 按内容类型管理分类和标签，显示引用关系和删除前检查 | owner、editor，破坏性操作由 owner 执行 |
| `/admin/media` | 上传、用途、替代文本、封面与 PDF 选择、被引用详情、删除 | owner、editor 可上传。editor 可编辑自己上传的描述。owner 审核是否可公开并负责删除 |
| `/admin/seo` | 全站 SEO 缺项检查、按项目或文章定位、标题与摘要预览。详情 SEO 与相应内容版本绑定 | owner、editor，公开生效随内容发布 |
| `/admin/contact-messages` | 列表、查看、标记处理状态，受控删除和保留期查看 | owner |
| `/admin/settings` | 站点标题、默认摘要及分享封面、导航配置、经批准的外链及索引开关 | owner |
| `/admin/administrators` | 查看预置成员、变更角色或停用，通过 `/api/v1/admin/administrators` 读取和更新 | owner，保留至少一个有效 owner，创建账号走部署命令 |
| `/admin/audit-logs` | 按操作者、对象、动作、时间过滤，查看可公开配置的更改摘要与请求 ID | owner，只读 |
| `/admin/login` | Better Auth 登录，退出、会话超时与失效反馈 | 定向创建的管理员与编辑账号 |
| `/admin/preview/{project,post}/[id]` | 使用公开站点组件渲染指定草稿，可返回编辑页 | owner、editor，Hono 独立认证和授权 |

管理员角色由受控操作初始化和变更，无公开注册页或注册 API。Refine `authProvider` 负责 UI 登录、退出和会话处理，路由保护与按钮权限提示基于 `GET /api/v1/admin/session`。API 授权由 Hono 独立执行。所有会话使用同源的 HttpOnly Cookie。来自 Hono 的 401 触发会话清理和登录引导，403 保留会话并给出权限反馈。登出或会话失效需要同时清理 TanStack Query 管理数据，避免下一个账号看到上一个会话缓存。

## 数据适配与并发

- Refine `dataProvider` 将资源、分页、筛选、排序和详情操作映射至 `/api/v1/admin/*`，校验服务器返回并将数据、总数及错误映射成 Refine 结构。表格以 URL 保存允许的搜索、筛选与排序参数，翻页以服务端总数为准。
- React Hook Form 使用共享 Zod 表单契约。输入就地反馈，服务器字段错误保留表单并聚焦首项，提交期间锁定当前动作。返回列表时保留原筛选。敏感或不可逆转的删除操作显示对象与影响范围，内容档案通常先归档。
- 编辑、删除与状态变更带上详情返回的强 ETag 值作为 `If-Match`，按契约区分缺少前置条件、版本过期和业务冲突。过期时保留本地输入，提供刷新与对比，再由操作者提交。采用服务端成功后刷新列表和详情的提交方式，避免假成功。
- 成功改变状态时，后台显示数据库状态和缓存同步进度（排队、已完成、需重试），以 API 返回的状态为准。总览呈现同步异常。owner 可查询 `/api/v1/admin/publication-events/{id}`，对未交付事件使用 `/retry` 重试。

## 编辑、预览和发布

1. 创建或修改公开内容先保存草稿，包括个人资料、经历、技能、站点设置、分类、标签、项目和文章。项目或文章正文、封面、可选外链和 SEO 字段属于同一待发布版本。已上线内容可同时存在新草稿，公开侧继续读取当前已发布版本。
2. TipTap 存储有版本约束的 ProseMirror JSON。允许段落、有限层级标题、列表、引用、代码块、经校验的链接和媒体引用。编辑器扩展及服务器端渲染共用同一节点规范。上传文件通过媒体资源 ID 引用。历史内容通过版本迁移维持显示。
3. 管理员打开受保护的预览页，通过 Hono 读取相应草稿和私有媒体，无草稿时可预览当前公开版本。路由和内嵌资源响应带 `no-store`、`noindex`，后端校验活动会话及权限。预览与公开页共享正文渲染组件、主题和断点，预览区显示所读版本及状态。
4. 发布前由 owner 核对表单必填项、内容归属、公开权限、媒体可用性和替代文本、SEO 及证据审核状态。项目成果与可量化数据须来自有权公开的资料。发布项目或文章时填写内部审核编号，由审计记录绑定批准的修订 ID。发布事务原子更新公开版本、审计记录及缓存重验证事件。归档触发刷新并撤下公开详情、内容列表与 sitemap 项。恢复归档内容回到草稿，重新审核后可发布。
5. 可信来源资料以审批判定后再整理到 CMS。保留资料出处和授权判断供后台核对，公开 DTO 明确允许的项目字段。联系消息、登录标识、存储密钥和内部引用永不经过公开内容接口。

## 媒体、SEO 与联系消息

- 媒体按「请求上传 → 写入隔离的对象存储 → 服务端确认真实类型、尺寸或体积 → 可引用」流转。本地存储与 R2 使用同一 API 工作流。草稿和后台展示采用鉴权读取。公开版本仅引用已获授权的媒体，媒体 URL 支持撤回，调用路径以 [API 设计](API.md) 为准。管理界面显示引用对象，已被在线版本引用的文件不得直接删除。
- 项目和文章可独立维护 SEO 标题、描述、分享图和索引设置。预览显示回退链和实际 canonical URL。canonical 来源、缓存标签和 sitemap 规则见 [SEO / GEO](SEO-GEO.md)。
- 联系消息后台按时间、处理状态分页，管理员查看内容时使用转义纯文本，邮件地址作为受控字段展示。默认保留期限及清理策略见 [安全设计](SECURITY.md)。审计记录处理状态与对象 ID，避免复制留言正文。

## 验收

- 真实联调覆盖 owner 与 editor 登录与登出、过期、403、跨账号缓存清理、变更角色、停用成员及保留最后一个 owner。前端隐藏的操作需直接请求 Hono 验证权限。
- Postgres 有真实内容时能够搜索、筛选、排序和翻页，新增草稿、并发编辑冲突、上传与引用校验可复现。后台列表、预览、发布和归档均由 API 驱动。
- 新草稿各阶段保持公开侧隔离，发布和归档后验证公开列表、项目或文章详情、分享元信息、媒体访问权限、sitemap 和缓存同步进度。
- 撤销会话后旧的草稿预览及私有媒体 URL 访问失败，审核人与实际状态变更在审计中可追溯。

[Refine Next.js 集成](https://refine.dev/core/docs/routing/integrations/next-js/) · [Refine Data Provider](https://refine.dev/core/docs/data/data-provider/) · [Refine Auth Provider](https://refine.dev/core/docs/authentication/auth-provider/) · [Tiptap Schema](https://tiptap.dev/docs/editor/core-concepts/schema)
