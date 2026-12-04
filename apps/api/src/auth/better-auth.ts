import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import type { Hono } from "hono";
import {
  adminMembers,
  type AdminRole,
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  type Database,
} from "@psyduck/database";
import type { AppBindings } from "../context.js";
import { Errors } from "../lib/errors.js";
import { assertTrustedOrigin } from "../lib/http.js";
import type { RateLimiter } from "../middleware/rate-limit.js";

export type AuthInstance = ReturnType<typeof createAuth>;

export function createAuth(options: {
  db: Database;
  appOrigin: string;
  secret: string;
  isProduction: boolean;
}) {
  return betterAuth({
    appName: "Psyduck",
    baseURL: options.appOrigin,
    basePath: "/api/auth",
    secret: options.secret,
    trustedOrigins: [options.appOrigin],
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema: {
        auth_users: authUsers,
        auth_sessions: authSessions,
        auth_accounts: authAccounts,
        auth_verifications: authVerifications,
      },
    }),
    user: {
      modelName: "auth_users",
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: false,
      },
    },
    account: {
      modelName: "auth_accounts",
    },
    verification: {
      modelName: "auth_verifications",
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
    },
    disabledPaths: ["/sign-up/email", "/sign-up"],
    advanced: {
      useSecureCookies: options.isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: options.isProduction,
      },
    },
  });
}

const ALLOWED_AUTH_ROUTES = new Set<string>([
  "POST /api/auth/sign-in/email",
  "POST /api/auth/sign-out",
  "GET /api/auth/get-session",
]);

export function registerAuthRoutes(
  app: Hono<AppBindings>,
  options: {
    auth: AuthInstance;
    appOrigin: string;
    rateLimiter: RateLimiter;
  },
): void {
  app.all("/api/auth/*", async (c) => {
    const method = c.req.method.toUpperCase();
    const pathname = new URL(c.req.url).pathname;

    if (pathname.startsWith("/api/auth/sign-up")) {
      throw Errors.forbidden("Public registration is disabled", "auth.signup_blocked");
    }

    const routeKey = `${method} ${pathname}`;
    if (!ALLOWED_AUTH_ROUTES.has(routeKey)) {
      throw Errors.notFound("Authentication endpoint is not enabled");
    }

    if (method === "POST") {
      assertTrustedOrigin(c, options.appOrigin);
    }

    if (routeKey === "POST /api/auth/sign-in/email") {
      const contentType = c.req.header("content-type") ?? "";
      if (!contentType.toLowerCase().includes("application/json")) {
        throw Errors.unsupportedMediaType("Expected application/json request body");
      }

      const rawBody = await c.req.raw.clone().text();
      if (Buffer.byteLength(rawBody, "utf8") > 8 * 1024) {
        throw Errors.payloadTooLarge();
      }

      let normalizedEmail = "anonymous";
      try {
        const parsed = JSON.parse(rawBody) as { email?: unknown };
        if (typeof parsed.email === "string" && parsed.email.trim()) {
          normalizedEmail = parsed.email.trim().toLowerCase();
        }
      } catch {
        throw Errors.badRequest("Malformed JSON request body");
      }

      await options.rateLimiter.consume(
        options.rateLimiter.policies.authLoginAccount,
        normalizedEmail,
      );
      const trustedSource = options.rateLimiter.extractTrustedSourceKey(c) ?? "global";
      await options.rateLimiter.consume(
        options.rateLimiter.policies.authLoginSource,
        trustedSource,
      );
    }

    const authResponse = await options.auth.handler(c.req.raw);
    const headers = new Headers(authResponse.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("X-Request-Id", c.get("requestId"));

    return new Response(authResponse.body, {
      status: authResponse.status,
      statusText: authResponse.statusText,
      headers,
    });
  });
}

export type ProvisionAdminInput = {
  email: string;
  name: string;
  password: string;
  role: AdminRole;
};

export type ProvisionAdminResult = {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  created: boolean;
};

export async function provisionAdminAccount(
  db: Database,
  input: ProvisionAdminInput,
): Promise<ProvisionAdminResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!email || !email.includes("@")) {
    throw new Error("A valid administrator email address is required.");
  }
  if (!name) {
    throw new Error("Administrator display name is required.");
  }
  if (input.password.length < 12 || input.password.length > 128) {
    throw new Error("Administrator password must be between 12 and 128 characters.");
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date();

  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(eq(authUsers.email, email))
      .limit(1);

    let userId: string;
    let created = false;

    if (existing.length > 0) {
      userId = existing[0].id;
      await tx
        .update(authUsers)
        .set({ name, emailVerified: true, updatedAt: now })
        .where(eq(authUsers.id, userId));
    } else {
      userId = randomUUID();
      created = true;
      await tx.insert(authUsers).values({
        id: userId,
        email,
        name,
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const existingAccount = await tx
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(and(eq(authAccounts.providerId, "credential"), eq(authAccounts.accountId, userId)))
      .limit(1);

    if (existingAccount.length > 0) {
      await tx
        .update(authAccounts)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(authAccounts.id, existingAccount[0].id));
    } else {
      await tx.insert(authAccounts).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    await tx
      .insert(adminMembers)
      .values({
        userId,
        role: input.role,
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: adminMembers.userId,
        set: {
          role: input.role,
          status: "active",
          updatedAt: now,
        },
      });

    return {
      userId,
      email,
      name,
      role: input.role,
      created,
    };
  });
}
