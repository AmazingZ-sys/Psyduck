import { desc, sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { authUsers } from "./auth.js";
import { contentEntries } from "./content.js";

export const contactMessageStatusEnum = pgEnum("contact_message_status", [
  "new",
  "read",
  "archived",
]);
export const outboxEventTypeEnum = pgEnum("outbox_event_type", [
  "published",
  "archived",
  "removed",
]);
export const outboxStatusEnum = pgEnum("outbox_status", [
  "pending",
  "leased",
  "delivered",
  "failed",
  "dead",
]);

export const contactMessages = pgTable(
  "contact_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    message: text("message").notNull(),
    status: contactMessageStatusEnum("status").notNull().default("new"),
    idempotencyKeyHash: text("idempotency_key_hash").notNull().unique(),
    requestHash: text("request_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    handledAt: timestamp("handled_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    index("contact_messages_status_created_idx").on(
      table.status,
      desc(table.createdAt),
      desc(table.id),
    ),
    index("contact_messages_expires_at_idx").on(table.expiresAt),
  ],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: text("actor_user_id").references(() => authUsers.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    requestId: text("request_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_logs_resource_created_idx").on(
      table.resourceType,
      table.resourceId,
      desc(table.createdAt),
    ),
    index("audit_logs_actor_created_idx").on(table.actorUserId, desc(table.createdAt)),
    index("audit_logs_action_created_idx").on(table.action, desc(table.createdAt)),
    index("audit_logs_created_idx").on(desc(table.createdAt), desc(table.id)),
  ],
);

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => contentEntries.id, { onDelete: "cascade" }),
    entryVersion: integer("entry_version").notNull(),
    eventType: outboxEventTypeEnum("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: outboxStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    leaseToken: uuid("lease_token"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    lastErrorCode: text("last_error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("outbox_events_entry_version_type_uidx").on(
      table.entryId,
      table.entryVersion,
      table.eventType,
    ),
    index("outbox_events_deliverable_idx")
      .on(table.nextAttemptAt, table.id)
      .where(sql`${table.status} IN ('pending', 'failed')`),
    index("outbox_events_lease_expires_idx")
      .on(table.leaseExpiresAt)
      .where(sql`${table.status} = 'leased'`),
  ],
);

export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    policy: text("policy").notNull(),
    keyHash: text("key_hash").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(1),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.policy, table.keyHash, table.windowStart] }),
    index("rate_limit_buckets_expires_at_idx").on(table.expiresAt),
  ],
);

export type ContactMessageStatus = (typeof contactMessageStatusEnum.enumValues)[number];
export type OutboxEventType = (typeof outboxEventTypeEnum.enumValues)[number];
export type OutboxStatus = (typeof outboxStatusEnum.enumValues)[number];
