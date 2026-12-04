# 安全、隐私与公开审核

| 信任边界 | 风险 | 设计 |
| --- | --- | --- |
| 浏览器 → Web → Hono | 未授权写入、会话跨环境、越权访问草稿 | 同源代理、HttpOnly 会话、Hono 逐请求鉴权、后台 SSR/预览禁缓存 |
| Hono → PostgreSQL | 输入越界、数据串环境、发布重试 | Zod、参数绑定、最小数据库角色、事务和状态转换 |
| 浏览器/Hono → R2 | 未审媒体公开、文件内容伪造、预签名 URL 泄漏 | 私有桶、短期 PUT、暂存和最终对象分区、服务端真实文件校验 |
| worker → Next | 伪造通知、任意路径失效、失败重试 | 原始正文 HMAC、时间窗口、严格 schema、固定事件映射与幂等 |
| CMS → 前台和搜索引擎 | 富文本 XSS、公司资料或个人信息泄漏 | 受控编辑节点、URL 白名单、公开字段投影、owner 发布审核 |

## 身份与权限

1. 每个环境设置固定的 Better Auth `baseURL`，指向本环境 Web canonical origin。`basePath` 为 `/api/auth`。只允许精确环境 origin，生产不信任临时部署通配域名，保留 Better Auth 的 Origin/CSRF 检查。生产及预发布的会话 Cookie 用 `HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/`，不设 `Domain`。Cookie 缓存禁用，以便撤销会话立即生效。不通过 URL、localStorage 或浏览器可读 Cookie 传令牌。 [Better Auth 选项](https://better-auth.com/docs/reference/options)、[Better Auth Cookies](https://better-auth.com/docs/concepts/cookies)
2. 公网 Hono 认证入口使用经过测试的操作 allowlist，只暴露客户端登录、会话检查和退出需要的方法和路径。`emailAndPassword.disableSignUp` 与 `disabledPaths` 同时关闭注册。部署侧预置命令以当期受支持的 Better Auth 服务端 API 创建账户，实际兼容在阶段 1 验证。如使用框架的 Admin 插件，限制其创建操作只从预置进程访问，插件字段进入统一迁移。初始密码来自安全输入或环境密钥，禁止输出及写进 seed。预置操作可重试，只有成功绑定活跃 `admin_members` 行的用户才有管理权限。 [Better Auth 管理插件](https://better-auth.com/docs/plugins/admin)
3. Hono 管理中间件先检查有效会话，再读取活跃角色。owner 可以发布、归档、恢复和删除内容、管理设置、公开媒体、联系消息、审核和角色。editor 可以编辑内容草稿、预览、读取所需资源及上传媒体。敏感事务在同一事务中重新核对 actor 的角色与状态，停用事务同时撤销该用户的会话并保持至少一个 owner。Next 管理页可利用服务端检查改善跳转体验，Hono 拒绝未认证和越权的所有数据操作。
4. 禁止把预览 token 暴露给访客。管理预览沿用管理员会话，响应 `private, no-store`、`X-Robots-Tag: noindex, nofollow`。预览媒体由管理接口鉴权。后台请求和重定向同样不进 CDN，服务端 SSR 只将指定 Cookie 转发到固定 API origin。

## 来源、缓存与滥用控制

- Cookie 写操作和联系表单检查精确 `Origin`、请求方法、内容类型与 Fetch Metadata。浏览器同源 API 默认无需 CORS。R2 只为受信 Web origin 和所需的上传 HTTP 方法、header 配置 CORS。Nginx 主机名和重写目标固定，外部传入的转发头不作为管理员权限依据。 [Better Auth 安全](https://better-auth.com/docs/reference/security)、[R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)
- 管理 API、媒体、写入、登录与预览响应使用 `Cache-Control: private, no-store` 或 `no-store`。Vercel 新项目可能按源站响应头缓存外部重写，按文档将 REST 与认证 rewrite 缓存关闭。预发布复测未授权读取和重复访问。Next 内部的公开 Data Cache 单独管理。 [Vercel 外部重写缓存控制](https://vercel.com/docs/routing/rewrites#caching-external-rewrites)
- 登录限流结合归一化账号 HMAC 和可验证的来源地址，联系人按可信来源/邮箱摘要和全局预算限制。Nginx 与 Hono 禁止使用未经确认的 `X-Forwarded-For` 作为限流身份。反代无法可靠确认访客地址时，保留应用级账号/邮箱哈希与受限全局配额，在 Web 入口使用经验证可用的边缘规则。阶段 1 记录真实链路验收结果。超限 `429` 附 `Retry-After`，提示不暴露账号是否存在。 [Vercel 请求头](https://vercel.com/docs/headers/request-headers)
- Nginx 与 Hono 同时限制 JSON、响应体相关路由的请求速率和超时。公共写入有限长度和幂等键，默认保留留言拟定 90 天，届时删除或匿名化，最终保留时限由上线隐私文案核对。请求日志只含请求 ID、路由模板、耗时、状态和必要的安全事件码。

## 富文本与媒体

- TipTap 用稳定、允许的节点和属性 schema 存储 JSON。前后台渲染使用受控映射与转义，正文与链接独立验证。清除脚本、事件属性、随意 HTML、任意嵌入、`javascript:` 和 `data:` URLs。站内路径和允许的 HTTPS 外链分别校验，Next 生成 JSON-LD 时对可能闭合 script 的字符进行转义。
- 使用 `Content-Security-Policy`、`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`Permissions-Policy` 和 `frame-ancestors` 约束浏览器权限。动态后台可以验证 nonce 方案，公开 ISR 页面用可兼容的策略先行报告、审查后落实，不因每请求 nonce 破坏路线渲染策略。对象域与图片依赖列入最小允许范围。
- 草稿上传只创建随机、暂存 key 的短期写入权限，生产禁止桶公开访问。图片初始只接受 JPEG、PNG、WebP，限制 10 MiB 与解码像素上限，重编码并移除 EXIF。PDF 初始限制 15 MiB，按下载附件提供，检查实际格式与允许内容，拒绝加密、含脚本或附件的文档。上传额度、暂存期限和检测流程在阶段 3 校验。最终文件使用新私有 key，旧 PUT 权限不影响已批准的对象。
- ready 媒体可由 owner 批准用于公开。API 逐次按当前已发布版本引用授权公开文件，归档或解绑后失去访问权限。可撤回图片使用原生 `img` 或 `next/image unoptimized`。回归时验证 HTML 没有该文件的 `/_next/image` 代理 URL，最后一个公开引用撤下后，已有公开 URL 立即由 Hono 返回 404。媒体文件与 API 路径需实测 Vercel 外部转发的下载行为。敏感资料先在本地审核，未批准的公司文件不应上传公共网站基础设施。

## Web 重验证签名

worker 使用独立于认证的环境 HMAC 密钥，`X-Revalidate-Key-Id` 支持轮换。签名输入采用 `timestamp + "." + rawBody`，请求携带 `X-Revalidate-Timestamp` 和 `X-Revalidate-Signature`。Next 先限定请求方法和正文大小，再以常量时间比较签名、验证时间偏移不超过 300 秒、用 Zod 检查事件 UUID、类型、动作、版本和 slug。仅允许映射表给出的标签和路径。worker 重试使用同一事件 ID 与新的请求签名，允许时间窗内幂等重复而无发布副作用。处理时始终由公开 API 读取当前版本。

发布作业的 `release-refresh` 使用独立 key ID 与密钥，且只允许执行固定范围的公开刷新。Web 校验该密钥的用途。部署和密钥轮换时保留上一部署可用的有效密钥窗口，回滚结束后按计划撤销。

## 机密管理与内容审核

- 数据库读写、迁移和备份使用不同身份。Web 没有数据库和 R2 写权限。R2、数据库、Better Auth、联系限流 HMAC、重验证密钥、Vercel token 和发布 SSH 密钥均按环境隔离。禁止由 `NEXT_PUBLIC_*` 暴露机密。Git 只保存变量名和无效示例值。
- 日志拒绝记录 Cookie、`Authorization`、签名、邮箱正文、凭据、SQL 入参、源资料、请求正文和 R2 签名 URL。运维保留按角色查询的审计摘要，记录谁在何时改动、发布或读取受限资源。 [Better Auth 部署安全](https://better-auth.com/docs/reference/security)
- 公司项目发布需核对素材可公开授权、本人贡献、产品及架构描述、外链、量化成果证据。默认以产品级抽象撰写，审核通过后才公开。账户、电话、地址或简历文件按本人认可的公开版本发布。草稿和内部核验材料不纳入 sitemap、索引、公开响应或部署镜像。
- 回归用例覆盖匿名/低权限访问、禁用与撤销、伪造来源、上传校验、富文本转义、归档后旧缓存、联系限流、敏感日志、签名事件失败重试与备份恢复。详见 [测试计划](TESTING.md)。
