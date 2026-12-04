# SEO 与生成式搜索可访问性

## URL、渲染和元信息

公开页面使用 Next.js 的 Metadata API。每个上线项目和文章拥有稳定的详情 URL，分别为 `/projects/[slug]` 和 `/blog/[slug]`。元信息与正文读取同一份已发布版本，动态标题和站点设置的回退由 `packages/seo` 统一处理。首屏标题、简介、已公开数据、作者、正文和主要内部链接来自服务端 HTML。结构化内容、文字与链接不依赖画布、点击或浏览器执行脚本。

| 项目 | 规则 |
| --- | --- |
| 标题和描述 | 详情优先使用当前发布版本的 SEO 字段，其次使用内容标题和可信摘要。其他页面使用页面职责及站点模板，每页名称清楚且独立 |
| Open Graph 与 Twitter Card | 固定使用生产站点允许的 HTTPS 绝对 URL，图像优先独立分享图，再用已公开封面或站点默认图。网页尺寸和替代说明与真实图像匹配，分享摘要复用已核验内容 |
| Canonical | 由受信任的生产 `SITE_URL`、路由和规范化导航参数生成，以部署配置统一协议、主机和尾斜杠，不按请求 Host 拼接。跟踪参数不进入 canonical。项目与文章详情生成自指 canonical，后台仅显示自动得出的地址 |
| 列表筛选 | 纯分页 URL 有内容时自指 canonical，第一页去掉 `page=1`，依靠真实分页链接串联。分类与标签组合在首版用 `noindex, follow`，不入站点地图。日后需要索引分类落地页时由单独的内容及 URL 设计决策启用 |
| 归档与不存在 | 归档后移除公开正文、列表及 sitemap 项，旧地址返回真实 404。若有经过核准的迁移且语义一致的后继地址，才配置永久跳转，并在 sitemap 中列最终地址 |
| 全站索引控制 | 仅在生产且发布版 `siteIndexable` 打开时允许索引。关闭时公开 HTML 返回 `noindex, follow`，sitemap 保留空集合，robots 不宣告 sitemap，同时保留抓取以便读取 noindex |
| 非生产、后台、预览 | 预览环境通过部署访问保护和 `X-Robots-Tag: noindex, nofollow` 降低泄露和索引风险。后台及私有预览仍以会话与 API 授权保护，响应无共享缓存，不列入 sitemap |

实现 `generateMetadata` 时复用详情查询、同一 slug 策略与公开 DTO。测试真实生产构建返回的 HTML，包含常见社交抓取 UA，检查标题、canonical、Open Graph、Twitter Card 位置与覆盖行为。构建或 API 故障时使错误可观测，避免把可索引的空白页作为正常结果发布。Next.js 支持在 App Router 配置这些行为。 [Metadata API](https://nextjs.org/docs/app/api-reference/functions/generate-metadata) · [Google 分页指南](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)

## JSON-LD 图谱

以生产 canonical 为基础，固定站点实体 ID `/#website` 和个人实体 ID `/#person`。公开显示的姓名、职业信息和链接在不同页面使用统一字段。数据由允许公开的字段构造，避免拼接用户输入为脚本。序列化时转义 `<` 等可能提前结束脚本标签的字符，验证输出仍为有效 JSON。

| 页面 | 类型与主要字段 |
| --- | --- |
| 首页 | `WebSite` 使用 `name`、`url` 和 `publisher`。`Person` 使用 `name`、`url`、确有根据的 `jobTitle` 与已核实社交链接 `sameAs` |
| 关于我 | `ProfilePage` 的 `mainEntity` 指向同一个 `Person`，正文内容与其信息一致 |
| 项目详情 | `CreativeWork` 表达站点上的案例文章，带 `name`、`description`、`url`、按需 `image` 与本文作者，团队或组织角色在版面上注明 |
| 文章详情 | `Article` 含 `headline`、`description`、`author`、`datePublished`、真实的公开 `dateModified`、可公开 `image` 以及 `mainEntityOfPage` |
| 有面包屑的内容页 | `BreadcrumbList` 的名称、位置和链接与可见导航一致。描述和链接取真实可访问的最终 URL |

结构化数据仅表达可验证的已发布信息。缺少图片、组织资历、社交账号或可公开成果时省略相应字段。以 Schema Markup Validator 检查 JSON-LD，Article 及符合条件的页面另用 Google Rich Results Test 验证。验证通过记录为格式合格。 [Schema.org ProfilePage](https://schema.org/ProfilePage) · [Schema.org CreativeWork](https://schema.org/CreativeWork) · [Google Article](https://developers.google.com/search/docs/appearance/structured-data/article) · [Next.js JSON-LD](https://nextjs.org/docs/app/guides/json-ld)

## Sitemap、Robots 和缓存

- `sitemap.ts` 组合实际可见的静态公共页面以及 `GET /api/v1/public/sitemap` 的索引候选列表。顺序由 API 约定，Next 按游标遍历，用内容类型、slug 和最近公开变更时间生成 sitemap。只包含返回 200 且允许索引的 canonical 页面。非生产站点省去提交。首版用单个 sitemap，接近服务限制后按公开内容拆分。
- `robots.ts` 在生产包含 sitemap URL 和条件明确的爬虫访问指令。对公开的 `noindex` 页面保留抓取能力，使爬虫能读取 noindex。后台、管理 API、重验证端点与草稿仍靠认证和隔离。验证非 HTML 公开简历 PDF 可独立配置索引倾向，若在线简历为唯一索引版本，PDF 响应用 `X-Robots-Tag: noindex`。
- 发布、归档、SEO 更新及全站索引设置变更触发已签名的缓存重验证事件。遵循 [总体架构](ARCHITECTURE.md) 的标签范围，验证详情和相应列表、站点配置、sitemap、元信息及媒体访问同步。正常情况下发布到前台更新的设计目标不超过 60 秒。缓存刷新事件失败时保留待重试记录，公开缓存的初始重验证间隔为 300 秒。上游不可用时按运维故障路径处理。

[Next.js Sitemap](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap) · [Google Sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview) · [Google Robots 与响应头规则](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)

## 搜索可发现性与内容证据

- 首页与关于页使用一致姓名和可核验专业定位。案例说明背景、职责范围、架构与实际取舍，以可公开出处说明数据来源或证据局限。项目和文章相互链接，形成可以直接进入的长篇内容和可读上下文。结构用有意义的标题、摘要、清单、图注、导航和作者说明。
- 建议上线时允许 Googlebot、Bingbot、OAI-SearchBot 访问已发布 HTML 及必要静态资源。站点所有者单独确认训练与生成式产品的内容使用偏好，建议首发限制 GPTBot 和 Google-Extended。OAI-SearchBot 与 GPTBot 分别用于搜索与可能用于训练的抓取。Google-Extended 是针对谷歌特定生成式产品的内容使用控制指令。用户触发的 ChatGPT-User 访问可能不受 robots 规则约束。验证 CDN 或 WAF 策略时核对官方公布的识别方法，继续实施既定授权。
- `llms.txt` 属可选文档入口，可由公开状态生成。首版省略，待评估维护价值。上线后通过搜索平台报告、服务访问日志和已发布内容检查发现覆盖缺口。这些检查用于评价可访问性、可抓取性及有效收录。

[Google 生成式搜索页面指南](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) · [Google 内容使用控制](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) · [OpenAI 爬虫说明](https://developers.openai.com/api/docs/bots)

## 验收

- 在有无 JavaScript、桌面与移动端检查主要公开页面，真实响应包含正确语言、标题、描述、唯一规范 URL、分享元信息、有序正文及完整可点击导航。对异常状态确认 HTTP 状态与索引控制一致。
- 发布、更新或归档两类内容后，验证 canonical、Open Graph、文章/案例 JSON-LD、项目或文章默认列表与 sitemap 的更新，以及受保护媒体的撤回行为。
- 抓取公开路由、筛选 URL、私有预览、后台与非生产站点。切换全站索引设置，检查 metadata、robots 的 Sitemap 声明和 sitemap 同步更新。测试带反序列化边界的内容字段能够保留合法文本且不会注入脚本标签。
- 记录 sitemap XML、robots 文本、抽样 HTML、结构化数据验证和追踪脚本报表至验收证据，审核页面事实来源与素材权限。正式上线后由有权限的站点管理员提交 sitemap 并抽查页面收录。
