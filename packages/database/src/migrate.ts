import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { pathToFileURL } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase, type DatabaseClient } from "./client.js";
import { getExpectedMigrationCount, resolveMigrationsFolder } from "./migration-meta.js";

export type MigrationRunResult = {
  migrationsFolder: string;
  expectedCount: number;
  appliedCount: number;
};

export async function runMigrations(
  target: string | DatabaseClient,
  customMigrationsFolder?: string,
): Promise<MigrationRunResult> {
  const migrationsFolder = resolveMigrationsFolder(customMigrationsFolder);
  const ownedClient = typeof target === "string" ? createDatabase(target) : null;
  const client = ownedClient ?? (target as DatabaseClient);

  try {
    await migrate(client.db, { migrationsFolder });
    const expectedCount = getExpectedMigrationCount(migrationsFolder);
    const result = await client.pool.query<{ applied_count: string }>(
      "SELECT COUNT(*)::text AS applied_count FROM drizzle.__drizzle_migrations",
    );
    const appliedCount = Number.parseInt(result.rows[0]?.applied_count ?? "0", 10);
    return { migrationsFolder, expectedCount, appliedCount };
  } finally {
    if (ownedClient) {
      await ownedClient.close();
    }
  }
}

async function main() {
  if (existsSync(".env")) {
    loadEnvFile();
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run database migrations.");
    process.exitCode = 1;
    return;
  }

  const result = await runMigrations(databaseUrl);
  console.info(
    `Applied PostgreSQL migrations cleanly (${result.appliedCount}/${result.expectedCount}).`,
  );
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error(
      "Database migration failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exitCode = 1;
  });
}
