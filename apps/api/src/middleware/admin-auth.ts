import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { adminMembers, type AdminRole, type Database } from "@psyduck/database";
import type { AdminActor, AppBindings } from "../context.js";
import type { AuthInstance } from "../auth/better-auth.js";
import { Errors } from "../lib/errors.js";
import { assertTrustedOrigin } from "../lib/http.js";
import type { RateLimiter } from "./rate-limit.js";

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function createAdminAuthMiddleware(options: {
  auth: AuthInstance;
  db: Database;
  appOrigin: string;
  rateLimiter: RateLimiter;
  allowedRoles?: AdminRole[];
}): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    c.header("X-Robots-Tag", "noindex, nofollow");

    const sessionResult = await options.auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!sessionResult?.session || !sessionResult?.user) {
      throw Errors.unauthenticated();
    }

    if (WRITE_METHODS.has(c.req.method.toUpperCase())) {
      assertTrustedOrigin(c, options.appOrigin);
    }

    const [member] = await options.db
      .select({
        userId: adminMembers.userId,
        role: adminMembers.role,
        status: adminMembers.status,
      })
      .from(adminMembers)
      .where(eq(adminMembers.userId, sessionResult.user.id))
      .limit(1);

    if (!member || member.status !== "active") {
      throw Errors.forbidden(
        "Administrator access is required or account is disabled",
        "auth.member_inactive",
      );
    }

    if (options.allowedRoles && !options.allowedRoles.includes(member.role)) {
      throw Errors.forbidden(
        "Insufficient role permissions for this operation",
        "auth.role_denied",
      );
    }

    if (WRITE_METHODS.has(c.req.method.toUpperCase())) {
      await options.rateLimiter.consume(options.rateLimiter.policies.adminWrite, member.userId);
    }

    const actor: AdminActor = {
      userId: sessionResult.user.id,
      email: sessionResult.user.email,
      name: sessionResult.user.name,
      role: member.role,
      status: member.status,
      sessionId: sessionResult.session.id,
      sessionExpiresAt:
        sessionResult.session.expiresAt instanceof Date
          ? sessionResult.session.expiresAt.toISOString()
          : new Date(sessionResult.session.expiresAt).toISOString(),
    };

    c.set("adminActor", actor);
    await next();
    c.header("Cache-Control", "private, no-store");
    c.header("X-Robots-Tag", "noindex, nofollow");
  };
}

export function requireOwnerRole(): MiddlewareHandler<AppBindings> {
  return async (c, next) => {
    const actor = c.get("adminActor");
    if (!actor) {
      throw Errors.unauthenticated();
    }
    if (actor.role !== "owner") {
      throw Errors.forbidden("Owner role is required for this operation", "auth.owner_required");
    }
    await next();
  };
}

export async function assertActiveActorInTransaction(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  userId: string,
  requiredRole?: AdminRole,
): Promise<{ userId: string; role: AdminRole }> {
  const [member] = await tx
    .select({
      userId: adminMembers.userId,
      role: adminMembers.role,
      status: adminMembers.status,
    })
    .from(adminMembers)
    .where(eq(adminMembers.userId, userId))
    .for("share")
    .limit(1);

  if (!member || member.status !== "active") {
    throw Errors.forbidden("Administrator account is no longer active", "auth.member_inactive");
  }

  if (requiredRole && member.role !== requiredRole) {
    throw Errors.forbidden("Insufficient role permissions", "auth.role_denied");
  }

  return { userId: member.userId, role: member.role };
}
