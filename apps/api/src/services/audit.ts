import { auditLogs, type Database } from "@psyduck/database";

type DbOrTx = Pick<Database, "insert">;

export async function recordAuditLog(
  db: DbOrTx,
  entry: {
    actorUserId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    requestId: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: entry.actorUserId,
    action: entry.action,
    resourceType: entry.resourceType,
    resourceId: entry.resourceId,
    requestId: entry.requestId,
    metadata: entry.metadata ?? {},
  });
}
