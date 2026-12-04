import { randomBytes } from "node:crypto";
import type { Database } from "@psyduck/database";
import { buildApp } from "./app-builder.js";
import { type AuthInstance, createAuth } from "./auth/better-auth.js";
import {
  createRateLimiter,
  type RateLimiter,
  type RateLimitPolicies,
} from "./middleware/rate-limit.js";
import type { RequestLogSink } from "./middleware/request-context.js";
import { wrapRuntime } from "./runtime.js";
import { LocalFileStorageAdapter, type StorageAdapter } from "./storage/adapter.js";

const DEFAULT_DEV_SECRET = randomBytes(32).toString("hex");

export type AppOptions = {
  db?: Database;
  checkDatabase?: () => Promise<void>;
  auth?: AuthInstance;
  storage?: StorageAdapter;
  rateLimiter?: RateLimiter;
  rateLimitPolicies?: Partial<RateLimitPolicies>;
  appOrigin?: string;
  betterAuthSecret?: string;
  rateLimitSecret?: string;
  uploadSigningSecret?: string;
  mediaLocalDir?: string;
  trustedProxyIpHeader?: string;
  isProduction?: boolean;
  serviceVersion?: string;
  logSink?: RequestLogSink;
};

export function createApp(options: AppOptions = {}) {
  const appOrigin = options.appOrigin ?? "http://localhost:3000";
  const isProduction = options.isProduction ?? false;
  const serviceVersion = options.serviceVersion ?? "1.0.0";
  const betterAuthSecret = options.betterAuthSecret ?? DEFAULT_DEV_SECRET;
  const rateLimitSecret = options.rateLimitSecret ?? betterAuthSecret;
  const uploadSigningSecret = options.uploadSigningSecret ?? betterAuthSecret;

  const rateLimiter =
    options.rateLimiter ??
    (options.db
      ? createRateLimiter({
          db: options.db,
          secret: rateLimitSecret,
          trustedProxyIpHeader: options.trustedProxyIpHeader,
          policies: options.rateLimitPolicies,
        })
      : undefined);

  const auth =
    options.auth ??
    (options.db
      ? createAuth({
          db: options.db,
          appOrigin,
          secret: betterAuthSecret,
          isProduction,
        })
      : undefined);

  const storage =
    options.storage ??
    (options.db
      ? new LocalFileStorageAdapter({
          baseDir: options.mediaLocalDir ?? ".data/media",
          signingSecret: uploadSigningSecret,
        })
      : undefined);

  const handle = wrapRuntime({
    db: options.db,
    checkDatabase: options.checkDatabase,
    auth,
    storage,
    rateLimiter,
    appOrigin,
    rateLimitSecret,
    isProduction,
    serviceVersion,
    logSink: options.logSink,
  });

  return buildApp(handle);
}
