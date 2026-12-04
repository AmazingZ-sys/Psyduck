import type { Context } from "hono";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import type {
  AdminMemberPatchInput,
  ContactMessageCreateInput,
  ContactMessagePatchInput,
} from "@psyduck/contracts";
import {
  adminMembers,
  auditLogs,
  authSessions,
  authUsers,
  contactMessages,
  contentEntries,
  contentRevisions,
  type Database,
  mediaAssets,
  outboxEvents,
} from "@psyduck/database";
import type { AdminActor } from "../context.js";
import { Errors } from "../lib/errors.js";
import { escapeLikePattern, hmacSha256Hex, sha256Hex } from "../lib/http.js";
import { assertActiveActorInTransaction } from "../middleware/admin-auth.js";
import type { RateLimiter } from "../middleware/rate-limit.js";
import { recordAuditLog } from "./audit.js";

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._-]{16,128}$/;
const CONTACT_RETENTION_DAYS = 90;

export async function submitPublicContactMessage(
  db: Database,
  rateLimiter: RateLimiter,
  rateLimitSecret: string,
  idempotencyKeyHeader: string | undefined,
  input: ContactMessageCreateInput,
  c: Context,
) {
  if (!idempotencyKeyHeader || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKeyHeader.trim())) {
    throw Errors.validation([
      {
        path: "Idempotency-Key",
        code: "invalid_string",
        message: "A high-entropy Idempotency-Key header (16-128 safe ASCII chars) is required",
      },
    ]);
  }

  // Verify published settings enable contact form
  const [settingsRow] = await db
    .select({ payload: contentRevisions.payload })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "settings"),
        eq(contentEntries.scope, ""),
        eq(contentEntries.slug, "default"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!settingsRow || settingsRow.payload.contactFormEnabled !== true) {
    throw Errors.forbidden("Contact form is currently disabled", "contact.disabled");
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const idempotencyKeyHash = hmacSha256Hex(
    rateLimitSecret,
    `contact_idempotency:${idempotencyKeyHeader.trim()}`,
  );
  const requestHash = sha256Hex(
    JSON.stringify({
      name: input.name.trim(),
      email: normalizedEmail,
      subject: input.subject.trim(),
      message: input.message.trim(),
    }),
  );

  // Check idempotency BEFORE consuming quota? Actually rate limit first to protect DB from brute force!
  await rateLimiter.consume(rateLimiter.policies.contactEmail, normalizedEmail);
  const trustedSource = rateLimiter.extractTrustedSourceKey(c);
  if (trustedSource) {
    await rateLimiter.consume(rateLimiter.policies.contactSource, trustedSource);
  }
  await rateLimiter.consume(rateLimiter.policies.contactGlobal, "global");

  const [existing] = await db
    .select({ id: contactMessages.id, requestHash: contactMessages.requestHash })
    .from(contactMessages)
    .where(eq(contactMessages.idempotencyKeyHash, idempotencyKeyHash))
    .limit(1);

  if (existing) {
    if (existing.requestHash === requestHash) {
      return { accepted: true as const };
    }
    throw Errors.conflict("Idempotency-Key was already used with a different message payload");
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + CONTACT_RETENTION_DAYS * 24 * 60 * 60 * 1_000);

  try {
    await db.insert(contactMessages).values({
      name: input.name.trim(),
      email: normalizedEmail,
      subject: input.subject.trim(),
      message: input.message.trim(),
      status: "new",
      idempotencyKeyHash,
      requestHash,
      createdAt: now,
      expiresAt,
      version: 1,
    });
  } catch {
    // Handle race condition on unique idempotencyKeyHash
    const [raceRow] = await db
      .select({ requestHash: contactMessages.requestHash })
      .from(contactMessages)
      .where(eq(contactMessages.idempotencyKeyHash, idempotencyKeyHash))
      .limit(1);
    if (raceRow && raceRow.requestHash === requestHash) {
      return { accepted: true as const };
    }
    throw Errors.conflict("Idempotency-Key was already used with a different message payload");
  }

  return { accepted: true as const };
}

function toAdminContactDto(row: typeof contactMessages.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    subject: row.subject,
    message: row.message,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    handledAt: row.handledAt ? row.handledAt.toISOString() : null,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function listAdminContactMessages(
  db: Database,
  query: { page: number; pageSize: number; status?: "new" | "read" | "archived"; q?: string },
) {
  const conditions = [];
  if (query.status) conditions.push(eq(contactMessages.status, query.status));
  if (query.q) {
    const pattern = `%${escapeLikePattern(query.q)}%`;
    conditions.push(
      or(ilike(contactMessages.name, pattern), ilike(contactMessages.subject, pattern))!,
    );
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(contactMessages).where(whereClause);

  const rows = await db
    .select()
    .from(contactMessages)
    .where(whereClause)
    .orderBy(desc(contactMessages.createdAt), desc(contactMessages.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map(toAdminContactDto),
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function getAdminContactMessage(
  db: Database,
  actor: AdminActor,
  id: string,
  requestId: string,
) {
  const [row] = await db.select().from(contactMessages).where(eq(contactMessages.id, id)).limit(1);

  if (!row) {
    throw Errors.notFound("Contact message not found");
  }

  // Minimal audit log — never copy message body or PII
  await recordAuditLog(db, {
    actorUserId: actor.userId,
    action: "contact_message.viewed",
    resourceType: "contact_message",
    resourceId: row.id,
    requestId,
    metadata: { status: row.status },
  });

  return toAdminContactDto(row);
}

export async function patchAdminContactMessage(
  db: Database,
  actor: AdminActor,
  id: string,
  ifMatchVersion: number,
  input: ContactMessagePatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const [existing] = await tx
      .select()
      .from(contactMessages)
      .where(eq(contactMessages.id, id))
      .for("update")
      .limit(1);

    if (!existing) {
      throw Errors.notFound("Contact message not found");
    }
    if (existing.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const now = new Date();
    const [updated] = await tx
      .update(contactMessages)
      .set({
        status: input.status,
        handledAt: now,
        version: existing.version + 1,
      })
      .where(eq(contactMessages.id, id))
      .returning();

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "contact_message.updated",
      resourceType: "contact_message",
      resourceId: id,
      requestId,
      metadata: { previousStatus: existing.status, status: updated.status },
    });

    return toAdminContactDto(updated);
  });
}

export async function deleteAdminContactMessage(
  db: Database,
  actor: AdminActor,
  id: string,
  ifMatchVersion: number,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const [existing] = await tx
      .select()
      .from(contactMessages)
      .where(eq(contactMessages.id, id))
      .for("update")
      .limit(1);

    if (!existing) {
      throw Errors.notFound("Contact message not found");
    }
    if (existing.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    await tx.delete(contactMessages).where(eq(contactMessages.id, id));
    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "contact_message.deleted",
      resourceType: "contact_message",
      resourceId: id,
      requestId,
      metadata: { previousStatus: existing.status },
    });
  });
}

export async function listAdminAuditLogs(
  db: Database,
  query: {
    page: number;
    pageSize: number;
    resourceType?: string;
    resourceId?: string;
    actorUserId?: string;
    action?: string;
    from?: string;
    to?: string;
  },
) {
  const conditions = [];
  if (query.resourceType) conditions.push(eq(auditLogs.resourceType, query.resourceType));
  if (query.resourceId) conditions.push(eq(auditLogs.resourceId, query.resourceId));
  if (query.actorUserId) conditions.push(eq(auditLogs.actorUserId, query.actorUserId));
  if (query.action) conditions.push(eq(auditLogs.action, query.action));
  if (query.from) conditions.push(gte(auditLogs.createdAt, new Date(query.from)));
  if (query.to) conditions.push(lte(auditLogs.createdAt, new Date(query.to)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(auditLogs).where(whereClause);

  const rows = await db
    .select()
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      requestId: row.requestId,
      metadata: row.metadata,
      createdAt: row.createdAt.toISOString(),
    })),
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function listAdminMembers(db: Database) {
  const rows = await db
    .select({
      userId: adminMembers.userId,
      role: adminMembers.role,
      status: adminMembers.status,
      createdAt: adminMembers.createdAt,
      updatedAt: adminMembers.updatedAt,
      email: authUsers.email,
      name: authUsers.name,
    })
    .from(adminMembers)
    .innerJoin(authUsers, eq(authUsers.id, adminMembers.userId))
    .orderBy(asc(adminMembers.createdAt), asc(adminMembers.userId));

  return rows.map((row) => ({
    userId: row.userId,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function patchAdminMember(
  db: Database,
  actor: AdminActor,
  targetUserId: string,
  input: AdminMemberPatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");

    // Lock all admin_members rows in deterministic order to guarantee last-active-owner invariant
    const allMembers = await tx
      .select()
      .from(adminMembers)
      .orderBy(asc(adminMembers.userId))
      .for("update");

    const target = allMembers.find((m) => m.userId === targetUserId);
    if (!target) {
      throw Errors.notFound("Administrator member not found");
    }

    const nextRole = input.role ?? target.role;
    const nextStatus = input.status ?? target.status;

    const remainingActiveOwners = allMembers.filter((m) => {
      const effectiveRole = m.userId === targetUserId ? nextRole : m.role;
      const effectiveStatus = m.userId === targetUserId ? nextStatus : m.status;
      return effectiveRole === "owner" && effectiveStatus === "active";
    }).length;

    if (remainingActiveOwners < 1) {
      throw Errors.conflict("At least one active owner must remain");
    }

    const now = new Date();
    await tx
      .update(adminMembers)
      .set({
        role: nextRole,
        status: nextStatus,
        updatedAt: now,
      })
      .where(eq(adminMembers.userId, targetUserId));

    // Immediately revoke all sessions when disabling an administrator
    if (nextStatus === "disabled") {
      await tx.delete(authSessions).where(eq(authSessions.userId, targetUserId));
    }

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "administrator.updated",
      resourceType: "administrator",
      resourceId: targetUserId,
      requestId,
      metadata: {
        previousRole: target.role,
        role: nextRole,
        previousStatus: target.status,
        status: nextStatus,
        sessionsRevoked: nextStatus === "disabled",
      },
    });

    const [user] = await tx
      .select({ email: authUsers.email, name: authUsers.name })
      .from(authUsers)
      .where(eq(authUsers.id, targetUserId))
      .limit(1);

    return {
      userId: targetUserId,
      email: user?.email ?? "",
      name: user?.name ?? "",
      role: nextRole,
      status: nextStatus,
      createdAt: target.createdAt.toISOString(),
      updatedAt: now.toISOString(),
    };
  });
}

function toPublicationEventDto(row: typeof outboxEvents.$inferSelect) {
  return {
    id: row.id,
    entryId: row.entryId,
    entryVersion: row.entryVersion,
    eventType: row.eventType,
    payload: row.payload,
    status: row.status,
    attempts: row.attempts,
    nextAttemptAt: row.nextAttemptAt.toISOString(),
    lastErrorCode: row.lastErrorCode,
    createdAt: row.createdAt.toISOString(),
    deliveredAt: row.deliveredAt ? row.deliveredAt.toISOString() : null,
  };
}

export async function getPublicationEvent(db: Database, id: string) {
  const [row] = await db.select().from(outboxEvents).where(eq(outboxEvents.id, id)).limit(1);
  if (!row) {
    throw Errors.notFound("Publication event not found");
  }
  return toPublicationEventDto(row);
}

export async function retryPublicationEvent(
  db: Database,
  actor: AdminActor,
  id: string,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const [existing] = await tx
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.id, id))
      .for("update")
      .limit(1);

    if (!existing) {
      throw Errors.notFound("Publication event not found");
    }
    if (existing.status === "delivered") {
      throw Errors.conflict("Delivered publication events cannot be retried");
    }

    const now = new Date();
    const [updated] = await tx
      .update(outboxEvents)
      .set({
        status: "pending",
        nextAttemptAt: now,
        leaseToken: null,
        leaseExpiresAt: null,
      })
      .where(eq(outboxEvents.id, id))
      .returning();

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "publication_event.retried",
      resourceType: "publication_event",
      resourceId: id,
      requestId,
      metadata: { previousStatus: existing.status, attempts: existing.attempts },
    });

    return toPublicationEventDto(updated);
  });
}

export async function getAdminDashboard(db: Database, actor: AdminActor) {
  const contentCounts = await db
    .select({
      kind: contentEntries.kind,
      status: sql<string>`CASE WHEN ${contentEntries.archivedAt} IS NOT NULL THEN 'archived' WHEN ${contentEntries.publishedRevisionId} IS NOT NULL THEN 'published' ELSE 'draft' END`,
      total: count(),
    })
    .from(contentEntries)
    .where(
      and(
        isNull(contentEntries.deletedAt),
        or(eq(contentEntries.kind, "project"), eq(contentEntries.kind, "post")),
      ),
    )
    .groupBy(
      contentEntries.kind,
      sql`CASE WHEN ${contentEntries.archivedAt} IS NOT NULL THEN 'archived' WHEN ${contentEntries.publishedRevisionId} IS NOT NULL THEN 'published' ELSE 'draft' END`,
    );

  const projects = { draft: 0, published: 0, archived: 0 };
  const posts = { draft: 0, published: 0, archived: 0 };
  for (const row of contentCounts) {
    const bucket = row.kind === "project" ? projects : posts;
    if (row.status === "draft" || row.status === "published" || row.status === "archived") {
      bucket[row.status] = Number(row.total ?? 0);
    }
  }

  const mediaCounts = await db
    .select({ state: mediaAssets.state, total: count() })
    .from(mediaAssets)
    .where(or(eq(mediaAssets.state, "ready"), eq(mediaAssets.state, "pending")))
    .groupBy(mediaAssets.state);

  const media = { ready: 0, pending: 0 };
  for (const row of mediaCounts) {
    if (row.state === "ready" || row.state === "pending") {
      media[row.state] = Number(row.total ?? 0);
    }
  }

  const outboxCounts = await db
    .select({ status: outboxEvents.status, total: count() })
    .from(outboxEvents)
    .groupBy(outboxEvents.status);

  const sync = { pending: 0, failed: 0, dead: 0, delivered: 0 };
  for (const row of outboxCounts) {
    if (row.status === "pending" || row.status === "leased") {
      sync.pending += Number(row.total ?? 0);
    } else if (row.status === "failed") {
      sync.failed += Number(row.total ?? 0);
    } else if (row.status === "dead") {
      sync.dead += Number(row.total ?? 0);
    } else if (row.status === "delivered") {
      sync.delivered += Number(row.total ?? 0);
    }
  }

  let contactCountsResult: { new: number; read: number; archived: number } | null = null;
  if (actor.role === "owner") {
    const rows = await db
      .select({ status: contactMessages.status, total: count() })
      .from(contactMessages)
      .groupBy(contactMessages.status);
    contactCountsResult = { new: 0, read: 0, archived: 0 };
    for (const row of rows) {
      contactCountsResult[row.status] = Number(row.total ?? 0);
    }
  }

  const recentRows = await db
    .select({
      id: contentEntries.id,
      kind: contentEntries.kind,
      slug: contentEntries.slug,
      publishedRevisionId: contentEntries.publishedRevisionId,
      archivedAt: contentEntries.archivedAt,
      updatedAt: contentEntries.updatedAt,
      title: contentRevisions.title,
    })
    .from(contentEntries)
    .leftJoin(
      contentRevisions,
      eq(
        contentRevisions.id,
        sql`COALESCE(${contentEntries.draftRevisionId}, ${contentEntries.publishedRevisionId})`,
      ),
    )
    .where(isNull(contentEntries.deletedAt))
    .orderBy(desc(contentEntries.updatedAt), desc(contentEntries.id))
    .limit(10);

  return {
    counts: {
      projects,
      posts,
      media,
      contactMessages: contactCountsResult,
    },
    sync,
    recentActivity: recentRows.map((r) => ({
      id: r.id,
      kind: r.kind,
      slug: r.slug,
      title: r.title ?? r.slug,
      status: r.archivedAt ? "archived" : r.publishedRevisionId ? "published" : "draft",
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}
