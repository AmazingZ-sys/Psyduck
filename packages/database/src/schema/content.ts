import { desc, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "./auth.js";
import { mediaAssets, mediaPurposeEnum } from "./media.js";

export const contentKindEnum = pgEnum("content_kind", [
  "profile",
  "settings",
  "experience",
  "skill",
  "project",
  "post",
  "category",
  "tag",
]);

export const indexPolicyEnum = pgEnum("index_policy", ["index", "noindex"]);

export const contentEntries = pgTable(
  "content_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: contentKindEnum("kind").notNull(),
    scope: text("scope").notNull().default(""),
    slug: text("slug").notNull(),
    draftRevisionId: uuid("draft_revision_id"),
    publishedRevisionId: uuid("published_revision_id"),
    firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("content_entries_kind_scope_slug_uidx").on(table.kind, table.scope, table.slug),
    foreignKey({
      name: "content_entries_draft_revision_fk",
      columns: [table.id, table.draftRevisionId],
      foreignColumns: [contentRevisions.entryId, contentRevisions.id],
    }),
    foreignKey({
      name: "content_entries_published_revision_fk",
      columns: [table.id, table.publishedRevisionId],
      foreignColumns: [contentRevisions.entryId, contentRevisions.id],
    }),
    check(
      "content_entries_scope_check",
      sql`((${table.kind} IN ('category', 'tag') AND ${table.scope} IN ('project', 'post')) OR (${table.kind} NOT IN ('category', 'tag') AND ${table.scope} = ''))`,
    ),
    check(
      "content_entries_singleton_slug_check",
      sql`(${table.kind} NOT IN ('profile', 'settings') OR ${table.slug} = 'default')`,
    ),
    index("content_entries_public_list_idx")
      .on(table.kind, desc(table.firstPublishedAt), desc(table.id))
      .where(
        sql`${table.publishedRevisionId} IS NOT NULL AND ${table.archivedAt} IS NULL AND ${table.deletedAt} IS NULL`,
      ),
    index("content_entries_public_sitemap_idx")
      .on(table.kind, table.slug)
      .where(
        sql`${table.publishedRevisionId} IS NOT NULL AND ${table.archivedAt} IS NULL AND ${table.deletedAt} IS NULL`,
      ),
    index("content_entries_admin_list_idx")
      .on(table.kind, desc(table.updatedAt), desc(table.id))
      .where(sql`${table.deletedAt} IS NULL`),
  ],
);

export const contentRevisions = pgTable(
  "content_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references((): AnyPgColumn => contentEntries.id, { onDelete: "cascade" }),
    revisionNumber: integer("revision_number").notNull(),
    schemaVersion: integer("schema_version").notNull().default(1),
    title: text("title").notNull(),
    summary: text("summary"),
    bodyJson: jsonb("body_json").$type<Record<string, unknown> | null>(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    authorEntryId: uuid("author_entry_id").references((): AnyPgColumn => contentEntries.id, {
      onDelete: "restrict",
    }),
    createdBy: text("created_by").references(() => authUsers.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("content_revisions_entry_rev_unique").on(table.entryId, table.revisionNumber),
    unique("content_revisions_entry_id_id_unique").on(table.entryId, table.id),
    index("content_revisions_author_entry_idx").on(table.authorEntryId, table.entryId),
    index("content_revisions_created_by_idx").on(table.createdBy),
  ],
);

export const contentSeo = pgTable(
  "content_seo",
  {
    revisionId: uuid("revision_id")
      .primaryKey()
      .references(() => contentRevisions.id, { onDelete: "cascade" }),
    metaTitle: text("meta_title"),
    metaDescription: text("meta_description"),
    ogMediaId: uuid("og_media_id").references(() => mediaAssets.id, { onDelete: "restrict" }),
    indexPolicy: indexPolicyEnum("index_policy"),
  },
  (table) => [index("content_seo_og_media_idx").on(table.ogMediaId)],
);

export const revisionTaxonomies = pgTable(
  "revision_taxonomies",
  {
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => contentRevisions.id, { onDelete: "cascade" }),
    taxonomyEntryId: uuid("taxonomy_entry_id")
      .notNull()
      .references(() => contentEntries.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.taxonomyEntryId] }),
    index("revision_taxonomies_taxonomy_rev_idx").on(table.taxonomyEntryId, table.revisionId),
  ],
);

export const revisionMediaLinks = pgTable(
  "revision_media_links",
  {
    revisionId: uuid("revision_id")
      .notNull()
      .references(() => contentRevisions.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaAssets.id, { onDelete: "restrict" }),
    purpose: mediaPurposeEnum("purpose").notNull(),
    position: integer("position").notNull().default(0),
    altOverride: text("alt_override"),
  },
  (table) => [
    primaryKey({ columns: [table.revisionId, table.mediaId, table.purpose] }),
    index("revision_media_links_media_rev_idx").on(table.mediaId, table.revisionId),
    uniqueIndex("revision_media_links_single_purpose_uidx")
      .on(table.revisionId, table.purpose)
      .where(sql`${table.purpose} IN ('cover', 'og', 'portrait', 'resume_pdf')`),
  ],
);

export type ContentKind = (typeof contentKindEnum.enumValues)[number];
export type IndexPolicy = (typeof indexPolicyEnum.enumValues)[number];
