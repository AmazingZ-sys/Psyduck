import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { serve } from "@hono/node-server";
import { createDatabase } from "@psyduck/database";
import { createApp } from "./app.js";
import { readApiEnv, resolveRuntimeSecrets } from "./env.js";
import {
  LocalFileStorageAdapter,
  S3StorageAdapter,
  type StorageAdapter,
} from "./storage/adapter.js";

if (existsSync(".env")) {
  loadEnvFile();
}

const environment = readApiEnv();
const secrets = resolveRuntimeSecrets(environment);
const database = environment.DATABASE_URL ? createDatabase(environment.DATABASE_URL) : undefined;

let storage: StorageAdapter | undefined;
if (database) {
  if (environment.MEDIA_STORAGE_DRIVER === "s3") {
    storage = new S3StorageAdapter({
      endpoint: environment.S3_ENDPOINT!,
      region: environment.S3_REGION,
      bucket: environment.S3_BUCKET!,
      accessKeyId: environment.S3_ACCESS_KEY_ID!,
      secretAccessKey: environment.S3_SECRET_ACCESS_KEY!,
    });
  } else {
    storage = new LocalFileStorageAdapter({
      baseDir: environment.MEDIA_LOCAL_DIR,
      signingSecret: secrets.uploadSigningSecret,
    });
  }
}

const app = createApp({
  db: database?.db,
  checkDatabase: database?.checkReady,
  storage,
  appOrigin: environment.APP_ORIGIN,
  betterAuthSecret: secrets.betterAuthSecret,
  rateLimitSecret: secrets.rateLimitSecret,
  uploadSigningSecret: secrets.uploadSigningSecret,
  mediaLocalDir: environment.MEDIA_LOCAL_DIR,
  trustedProxyIpHeader: environment.TRUSTED_PROXY_IP_HEADER,
  isProduction: environment.NODE_ENV === "production",
  serviceVersion: environment.SERVICE_VERSION,
});

const server = serve(
  {
    fetch: app.fetch,
    hostname: environment.API_HOST,
    port: environment.API_PORT,
  },
  ({ address, port }) => {
    console.info(`Psyduck API listening on ${address}:${port}`);
  },
);

server.once("close", () => {
  void database?.close().catch(() => {
    process.exitCode = 1;
    console.error("Could not close the PostgreSQL connection pool.");
  });
});

function shutdown() {
  process.off("SIGINT", shutdown);
  process.off("SIGTERM", shutdown);
  server.close();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
