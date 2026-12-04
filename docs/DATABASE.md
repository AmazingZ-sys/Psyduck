# 数据库设计

PostgreSQL 18.7 为拟定兼容基线。数据库字段使用英文 snake_case，时间使用 `timestamptz` 并在 DTO 中返回 ISO 8601，日历日期使用 `date`。业务主键用 UUID，Better Auth 表和其关联外键使用适配器锁定版本定义的 ID 类型。以下是实现输入，Drizzle schema、SQL migration 和 seed 在 [开发阶段](DEVELOPMENT.md) 落地。

## ER 图

```mermaid
erDiagram
    AUTH_USERS ||--o{ AUTH_SESSIONS : has
    AUTH_USERS ||--o{ AUTH_ACCOUNTS : has
    AUTH_USERS ||--o| ADMIN_MEMBERS : authorizes
    AUTH_USERS o|--o{ CONTENT_REVISIONS : authors
    AUTH_USERS o|--o{ MEDIA_ASSETS : uploads
    AUTH_USERS o|--o{ AUDIT_LOGS : acts
    CONTENT_ENTRIES ||--o{ CONTENT_REVISIONS : owns
    CONTENT_ENTRIES o|--o{ CONTENT_REVISIONS : public_author
    CONTENT_ENTRIES o|--o| CONTENT_REVISIONS : current_draft
    CONTENT_ENTRIES o|--o| CONTENT_REVISIONS : current_public
    CONTENT_REVISIONS ||--o| CONTENT_SEO : describes
    CONTENT_REVISIONS ||--o{ REVISION_TAXONOMIES : classifies
    CONTENT_ENTRIES ||--o{ REVISION_TAXONOMIES : taxonomy_target
    CONTENT_REVISIONS ||--o{ REVISION_MEDIA_LINKS : references
    MEDIA_ASSETS ||--o{ REVISION_MEDIA_LINKS : attached
    CONTENT_ENTRIES ||--o{ OUTBOX_EVENTS : originates
    CONTACT_MESSAGES o|--o{ AUDIT_LOGS : access_by_resource_id
    AUTH_VERIFICATIONS {
        text id PK
        text identifier
        timestamp expires_at
    }
    RATE_LIMIT_BUCKETS {
        text policy PK
        text key_hash PK
        timestamp window_start PK
        int count
    }
```

`audit_logs.resource_id` 是多态追踪字段，图中的联系消息关联为逻辑关系。`auth_verifications` 由认证框架按 identifier 查找，不对用户建外键。

## 表与关键字段

| 表 | 字段与关系 |
| --- | --- |
| `auth_users`、`auth_sessions`、`auth_accounts`、`auth_verifications` | 认证核心实体。逻辑上分别含用户 ID/邮箱、用户 ID/会话令牌/过期时间、用户 ID/认证提供者/凭据、验证标识/值/过期时间。锁定 Better Auth 版本后由其 CLI 导出 Drizzle 声明并审阅表名、索引、字段、会话相关策略和外键，所有变更纳入统一迁移 |
| `admin_members` | `user_id` PK/FK，`role` 为 `owner` 或 `editor`，`status` 为 `active` 或 `disabled`，`created_at`、`updated_at`。角色读实时数据库，停用同步撤销会话，变更须保留至少一个活跃 owner |
| `content_entries` | `id` PK，`kind`、`scope`、`slug`、`draft_revision_id`、`published_revision_id`、`first_published_at`、`archived_at`、`deleted_at`、`version`、`created_at`、`updated_at`。唯一键 `(kind, scope, slug)`。`profile` 与 `settings` 固定 `slug='default'`、`scope=''`。仅 taxonomy 使用 scope。slug 使用小写连字符形式，首次发布后固定 |
| `content_revisions` | `id` PK，`entry_id` FK，`revision_number`、`schema_version`、`title`、`summary`、`body_json`、`payload`、`sort_order`、`is_featured`、`author_entry_id` 可空 FK、`created_by`、`created_at`。`(entry_id, revision_number)` 唯一，`(entry_id, id)` 唯一并供两个版本指针的复合外键，保证指针指向自身版本。保存是追加操作，`body_json` 仅使用受控的 TipTap 节点 |
| `content_seo` | `revision_id` PK/FK，`meta_title`、`meta_description`、`og_media_id`、`index_policy`。字段允许为空并使用已发布内容生成默认值，canonical 由站点 URL 和路由生成。独立 SEO 更新与该内容同属一个 draft 版本 |
| `revision_taxonomies` | `revision_id`、`taxonomy_entry_id` 联合 PK。发布事务检查 taxonomy 类型、scope、公开指针与关联冲突。更新分类文案时，读取 taxonomy 的当前公开版本 |
| `media_assets` | `id` PK，`kind` 为 `image`/`pdf`，`state` 为 `pending`/`processing`/`ready`/`rejected`/`deleted`，`staging_key`、`storage_key`、`mime_type`、`size_bytes`、`sha256`、`width`、`height`、`alt_text`、`variants`、`visibility`（`private`/`public_eligible`）、`version`、`uploaded_by`、`expires_at`、`created_at` |
| `revision_media_links` | `revision_id`、`media_id`、`purpose` 联合 PK，辅以 `position`、`alt_override`。用途为 `cover`、`gallery`、`body`、`og`、`portrait` 或 `resume_pdf`。单值用途通过 partial unique index 或服务层断言限一条，`content_seo.og_media_id` 与 `og` 链接一同存储 |
| `contact_messages` | `id` PK，`name`、`email`、`subject`、`message`、`status`（`new`/`read`/`archived`）、`idempotency_key_hash`、`request_hash`、`created_at`、`handled_at`、`expires_at`、`version`。联系窗口内幂等键唯一。消息内容不进入审计 payload |
| `audit_logs` | `id` PK，`actor_user_id` FK，可空以支持系统任务，`action`、`resource_type`、`resource_id`、`request_id`、`metadata`、`created_at`。事务内追加，业务连接角色权限限读写追加。发布 metadata 记录新公开修订的 `published_revision_id` 及仅 owner 可查的 `review_ref`，仅存短编号 |
| `outbox_events` | `id` PK，`entry_id` FK，`entry_version`、`event_type`、`payload`、`status`、`attempts`、`next_attempt_at`、`lease_token`、`lease_expires_at`、`last_error_code`、`created_at`、`delivered_at`。`(entry_id, entry_version, event_type)` 唯一，payload 只承载失效范围所需的类型和路由键 |
| `rate_limit_buckets` | `policy`、`key_hash`、`window_start` 联合 PK，`count`、`expires_at`。key 使用服务器密钥派生，原始地址和大段输入不入库 |

`content_revisions.payload` 使用带版本的 Zod schema，保存、发布与读取全部校验。共用 title、摘要、正文、排序和精选字段，按白名单使用具体类型字段。

| `kind` | `payload` 代表字段与约束 |
| --- | --- |
| `profile` | `display_name`、`headline`、`location_label`、`public_email`、`links`。头像与简历 PDF 用媒体关系。公开联系方式可缺省 |
| `experience` | `organization_name`、`job_title`、`start_date`、`end_date`、`highlights`。起止采用年月，顺序合法，进行中结束年月为空 |
| `project` | `role`、`period`、`stack`、`context`、`responsibilities`、`architecture`、`challenges`、`outcomes`、`links`。公开文案和已确认量化结果通过审核，与内部核验笔记隔离 |
| `skill` | `name`、`group`、`description`。稳定排序，展示能力描述 |
| `post` | `reading_minutes`。`author_entry_id` 使用修订的独立 FK，需关联有效个人资料。正文从结构化节点生成，目录和阅读时间按内容计算 |
| `category`、`tag` | `label`、`description`。`scope` 为 `project` 或 `post`，同 scope 内 slug 唯一 |
| `settings` | `site_name`、`site_description`、`contact_form_enabled`、`default_og_media_id`、`public_links`、`navigation`、`site_indexable`。导航项为 `{path,label}[]`，限 `/`、`/about`、`/projects`、`/blog`、`/resume`、`/contact`，占用路径无重复。`site_indexable` 为 boolean，未配置默认 false。部署域名及密钥由环境提供 |

## 版本、约束和删除

1. 新建 entry 创建不可变的初始草稿。创建草稿、保存草稿与 SEO 修改在同一事务内追加 revision、媒体/分类记录并更新 draft 指针，保留现存的公开指针。管理员列表显示生命周期和 `hasDraftChanges`。
2. 发布持有 entry 行锁并比对 `version`。校验前台必需字段、可公开文案与素材、slug、作者和分类，必要时按固定顺序锁住被依赖条目/媒体后再次查验引用，确保并发撤下与发布无法产生失效引用。更新公开指针、清除本次 draft 指针、写 audit/outbox 同事务提交，`first_published_at` 只写一次。
3. 归档清空公开指针，用既有草稿或最后一版公开内容作为待审草稿，记录 `archived_at`。恢复清除归档标记并保留草稿，重新发布需走完整检查。分类、标签和作者资料有当前公开引用时拒绝移除，先处理引用方。公开媒体访问也检查当前引用，历史 rev 保留用于查验。
4. 删除是标记 `deleted_at` 的操作，公开条目须归档后才允许删除。已有公开 URL 保留 slug 占用，避免旧 URL 指向新项目。私有草稿历史、媒体与留言按保留计划由授权维护任务清理，审计引用保留最小记录。
5. `content_entries.version` 每次状态变更递增，HTTP 用 ETag 表达。所有默认读显式排除软删除。公开查找使用 `published_revision_id IS NOT NULL` 且 `archived_at IS NULL`。

## 索引与任务

- 各表 PK、唯一键及外键查询索引随迁移创建。公开列表用按 kind 和 `first_published_at DESC, id DESC` 的 partial index，设计与 SQL 固定排序对齐。后台按 `(kind, updated_at DESC, id DESC)` 查列表，查询字段白名单内用参数化的有界文本匹配，达到真实数据瓶颈后再评估 trigram 或专用搜索。
- 为 taxonomy 和 media 链接加反向索引 `(taxonomy_entry_id, revision_id)`、`(media_id, revision_id)`，为反查作者引用加 `(author_entry_id, entry_id)`。媒体后台走 `(state, created_at)`，消息走 `(status, created_at DESC, id DESC)` 和 `expires_at`，审计走 `(resource_type, resource_id, created_at DESC)`。
- outbox 按 `(next_attempt_at, id)` 建待交付 partial index，另建租约到期索引。worker 在短事务使用 `FOR UPDATE SKIP LOCKED` 批量领取并据 `lease_token` 条件更新，HTTP 在事务外执行。断线和重复派发使用新签名及同一事件 ID，重复失效可安全执行，超出重试上限后进入 dead 状态供授权重放。 [PostgreSQL SELECT](https://www.postgresql.org/docs/18/sql-select.html)
- 审计、限流、outbox 的定期清理使用保留期与有界批次，pending/processing 资源超时后清理 staging。媒体 ready 后不可覆盖文件，替换走另一个媒体 ID。

## 迁移、初始化与恢复

1. 将 `packages/database/src/schema/` 拆分为 auth、content、media、operations，生成的 SQL 和迁移元数据提交到 `packages/database/migrations/`。阶段 1 先应用认证与业务基表，随后在阶段 2–3 增加实际内容关系与运营字段。每次变更审核生成 SQL，分别在空库和上一发行版的库上验证。
2. 开发与生产通过 `drizzle-kit generate` 和 `drizzle-kit migrate` 对 SQL 迁移，生产只运行审查过的版本化 SQL。迁移进程串行执行，并使用能改 schema 的独立身份。应用角色只有所需读写权限。扩展和收缩分步发布以保留上一应用版本的兼容窗口。 [Drizzle migrate](https://orm.drizzle.team/docs/drizzle-kit-migrate)
3. `seed` 是幂等的。默认设置从部署环境读取并初始为可编辑草稿，只插入缺失的初始化内容。开发测试 fixture 与生产 seed 分离，生产站点不得自动导入候选项目、个人联系方式或公司资料。首个 owner 通过安全预置入口创建，认证凭据按 [安全设计](SECURITY.md) 处理。
4. PostgreSQL 使用加密、异地、定期和重大迁移前备份，并保留符合 [部署运行手册](DEPLOYMENT.md) 的恢复点。恢复演练在隔离环境验证 schema 版本、当前公开指针、媒体对象完整性及发布事件，R2 数据和数据库清单独立检查。重复恢复工具须避免向生产 Web 派发旧事件。
