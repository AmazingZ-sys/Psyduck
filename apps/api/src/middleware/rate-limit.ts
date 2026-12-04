import type { Context } from "hono";
import { sql } from "drizzle-orm";
import { type Database, rateLimitBuckets } from "@psyduck/database";
import { Errors } from "../lib/errors.js";
import { hmacSha256Hex } from "../lib/http.js";

export type RateLimitPolicyConfig = {
  policy: string;
  limit: number;
  windowSeconds: number;
};

export type RateLimitPolicies = {
  authLoginAccount: RateLimitPolicyConfig;
  authLoginSource: RateLimitPolicyConfig;
  contactEmail: RateLimitPolicyConfig;
  contactSource: RateLimitPolicyConfig;
  contactGlobal: RateLimitPolicyConfig;
  adminWrite: RateLimitPolicyConfig;
  publicRead: RateLimitPolicyConfig;
};

export const DEFAULT_RATE_LIMIT_POLICIES: RateLimitPolicies = {
  authLoginAccount: { policy: "auth_login_account", limit: 10, windowSeconds: 900 },
  authLoginSource: { policy: "auth_login_source", limit: 30, windowSeconds: 900 },
  contactEmail: { policy: "contact_email", limit: 5, windowSeconds: 900 },
  contactSource: { policy: "contact_source", limit: 20, windowSeconds: 900 },
  contactGlobal: { policy: "contact_global", limit: 100, windowSeconds: 3600 },
  adminWrite: { policy: "admin_write", limit: 120, windowSeconds: 60 },
  publicRead: { policy: "public_read", limit: 300, windowSeconds: 60 },
};

export type RateLimiter = {
  consume: (config: RateLimitPolicyConfig, rawKey: string) => Promise<void>;
  extractTrustedSourceKey: (c: Context) => string | null;
  policies: RateLimitPolicies;
};

export function createRateLimiter(options: {
  db: Database;
  secret: string;
  trustedProxyIpHeader?: string;
  policies?: Partial<RateLimitPolicies>;
}): RateLimiter {
  const policies: RateLimitPolicies = {
    ...DEFAULT_RATE_LIMIT_POLICIES,
    ...options.policies,
  };

  async function consume(config: RateLimitPolicyConfig, rawKey: string): Promise<void> {
    const nowMs = Date.now();
    const windowMs = config.windowSeconds * 1_000;
    const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
    const windowStart = new Date(windowStartMs);
    const expiresAt = new Date(windowStartMs + windowMs);
    const keyHash = hmacSha256Hex(options.secret, `${config.policy}:${rawKey}`);

    const [row] = await options.db
      .insert(rateLimitBuckets)
      .values({
        policy: config.policy,
        keyHash,
        windowStart,
        count: 1,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: [rateLimitBuckets.policy, rateLimitBuckets.keyHash, rateLimitBuckets.windowStart],
        set: {
          count: sql`${rateLimitBuckets.count} + 1`,
        },
      })
      .returning({ count: rateLimitBuckets.count });

    if ((row?.count ?? 0) > config.limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((expiresAt.getTime() - nowMs) / 1_000));
      throw Errors.rateLimited(retryAfterSeconds);
    }
  }

  function extractTrustedSourceKey(c: Context): string | null {
    if (!options.trustedProxyIpHeader) {
      return null;
    }
    const headerValue = c.req.header(options.trustedProxyIpHeader)?.trim();
    if (!headerValue) {
      return null;
    }
    // Reject comma-separated spoofed chains; only accept a single trimmed IP token.
    if (headerValue.includes(",") || headerValue.length > 64) {
      return null;
    }
    return headerValue;
  }

  return {
    consume,
    extractTrustedSourceKey,
    policies,
  };
}
