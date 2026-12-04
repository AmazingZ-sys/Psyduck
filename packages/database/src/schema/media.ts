import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authUsers } from "./auth.js";

export const mediaKindEnum = pgEnum("media_kind", ["image", "pdf"]);
export const mediaStateEnum = pgEnum("media_state", [
  "pending",
  "processing",
  "ready",
  "rejected",
  "deleted",
]);
export const mediaVisibilityEnum = pgEnum("media_visibility", ["private", "public_eligible"]);
export const mediaPurposeEnum = pgEnum("media_purpose", [
  "cover",
  "gallery",
  "body",
  "og",
  "portrait",
  "resume_pdf",
]);

export type MediaVariantRecord = {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
};

export type MediaVariantsMap = Partial<
  Record<"original" | "display" | "thumbnail", MediaVariantRecord>
>;

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: mediaKindEnum("kind").notNull(),
    state: mediaStateEnum("state").notNull().default("pending"),
    stagingKey: text("staging_key").unique(),
    storageKey: text("storage_key").unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256"),
    width: integer("width"),
    height: integer("height"),
    altText: text("alt_text"),
    variants: jsonb("variants").$type<MediaVariantsMap | null>(),
    visibility: mediaVisibilityEnum("visibility").notNull().default("private"),
    version: integer("version").notNull().default(1),
    uploadedBy: text("uploaded_by").references(() => authUsers.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("media_assets_state_created_idx").on(table.state, table.createdAt),
    index("media_assets_uploaded_by_idx").on(table.uploadedBy, table.createdAt),
    index("media_assets_staging_expires_idx")
      .on(table.expiresAt)
      .where(sql`${table.state} IN ('pending', 'processing')`),
  ],
);

export type MediaKind = (typeof mediaKindEnum.enumValues)[number];
export type MediaState = (typeof mediaStateEnum.enumValues)[number];
export type MediaVisibility = (typeof mediaVisibilityEnum.enumValues)[number];
export type MediaPurpose = (typeof mediaPurposeEnum.enumValues)[number];
