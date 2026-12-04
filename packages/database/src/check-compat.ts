import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { pathToFileURL } from "node:url";
import { createDatabase, type DatabaseClient } from "./client.js";
import { readMigrationDescriptors, resolveMigrationsFolder } from "./migration-meta.js";

export type CompatibilityIssueCode =
  | "POSTGRES_VERSION_UNSUPPORTED"
  | "MISSING_MIGRATION_MANIFEST"
  | "UNMANAGED_SCHEMA"
  | "DATABASE_AHEAD_OF_RELEASE"
  | "MIGRATION_HASH_MISMATCH"
  | "OUT_OF_ORDER_MIGRATION";

export type CompatibilityIssue = {
  code: CompatibilityIssueCode;
  message: string;
};

export type DatabaseCompatibilityReport = {
  compatible: boolean;
  mode: "deploy" | "rollback";
  postgresVersion: string;
  postgresMajorVersion: number;
  appliedCount: number;
  targetCount: number;
  pendingCount: number;
  pendingTags: string[];
  issues: CompatibilityIssue[];
};

export type CheckCompatibilityOptions = {
  migrationsFolder?: string;
  minPostgresMajorVersion?: number;
  allowAhead?: boolean;
};

const CORE_APPLICATION_TABLES = [
  "admin_profiles",
  "projects",
  "posts",
  "site_settings",
  "media_assets",
];

type AppliedMigrationRow = {
  id: number;
  hash: string;
  created_at: string | number | null;
};

export async function checkDatabaseCompatibility(
  target: string | DatabaseClient,
  options: CheckCompatibilityOptions = {},
): Promise<DatabaseCompatibilityReport> {
  const migrationsFolder = resolveMigrationsFolder(options.migrationsFolder);
  const minMajor = options.minPostgresMajorVersion ?? 18;
  const allowAhead = options.allowAhead ?? false;
  const ownedClient = typeof target === "string" ? createDatabase(target) : null;
  const client = ownedClient ?? (target as DatabaseClient);

  const issues: CompatibilityIssue[] = [];

  try {
    const versionResult = await client.pool.query<{
      server_version: string;
      server_version_num: string;
    }>(
      "SELECT current_setting('server_version') AS server_version, current_setting('server_version_num') AS server_version_num",
    );

    const postgresVersion = versionResult.rows[0]?.server_version ?? "unknown";
    const versionNum = Number.parseInt(versionResult.rows[0]?.server_version_num ?? "0", 10);
    const postgresMajorVersion = Number.isFinite(versionNum) ? Math.floor(versionNum / 10_000) : 0;

    if (postgresMajorVersion < minMajor) {
      issues.push({
        code: "POSTGRES_VERSION_UNSUPPORTED",
        message: `PostgreSQL major version ${postgresMajorVersion} is below required minimum ${minMajor}.`,
      });
    }

    const expectedMigrations = readMigrationDescriptors(migrationsFolder);
    if (expectedMigrations.length === 0) {
      issues.push({
        code: "MISSING_MIGRATION_MANIFEST",
        message: "No Drizzle migration entries found in target release manifest.",
      });
    }

    const ledgerCheck = await client.pool.query<{ table_name: string | null }>(
      "SELECT to_regclass('drizzle.__drizzle_migrations')::text AS table_name",
    );
    const hasLedger = Boolean(ledgerCheck.rows[0]?.table_name);

    let appliedRows: AppliedMigrationRow[] = [];

    if (!hasLedger) {
      const existingTablesResult = await client.pool.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])",
        [CORE_APPLICATION_TABLES],
      );
      if (existingTablesResult.rows.length > 0) {
        issues.push({
          code: "UNMANAGED_SCHEMA",
          message: `Found application tables (${existingTablesResult.rows.map((r) => r.tablename).join(", ")}) without drizzle.__drizzle_migrations history. Refusing to migrate an unmanaged or pushed database.`,
        });
      }
    } else {
      const rowsResult = await client.pool.query<AppliedMigrationRow>(
        "SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id ASC",
      );
      appliedRows = rowsResult.rows;
    }

    if (appliedRows.length > expectedMigrations.length && !allowAhead) {
      issues.push({
        code: "DATABASE_AHEAD_OF_RELEASE",
        message: `Database has ${appliedRows.length} applied migrations, which is ahead of target release (${expectedMigrations.length}). Refusing unexpected downgrade.`,
      });
    }

    const overlapCount = Math.min(appliedRows.length, expectedMigrations.length);
    for (let index = 0; index < overlapCount; index += 1) {
      const applied = appliedRows[index];
      const expected = expectedMigrations[index];
      if (!applied || !expected) {
        continue;
      }
      if (applied.hash !== expected.hash) {
        issues.push({
          code: "MIGRATION_HASH_MISMATCH",
          message: `Migration #${index} (${expected.tag}) hash mismatch between database history and release SQL artifact.`,
        });
      }
    }

    const lastAppliedCreatedAt =
      appliedRows.length > 0
        ? Math.max(...appliedRows.map((row) => Number(row.created_at ?? 0)))
        : -1;

    const pending = expectedMigrations.slice(appliedRows.length);
    for (const migration of pending) {
      if (lastAppliedCreatedAt >= 0 && migration.when <= lastAppliedCreatedAt) {
        issues.push({
          code: "OUT_OF_ORDER_MIGRATION",
          message: `Pending migration ${migration.tag} (when=${migration.when}) is not newer than last applied migration timestamp (${lastAppliedCreatedAt}).`,
        });
      }
    }

    return {
      compatible: issues.length === 0,
      mode: allowAhead ? "rollback" : "deploy",
      postgresVersion,
      postgresMajorVersion,
      appliedCount: appliedRows.length,
      targetCount: expectedMigrations.length,
      pendingCount: pending.length,
      pendingTags: pending.map((entry) => entry.tag),
      issues,
    };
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
    console.error("DATABASE_URL is required to run the database compatibility check.");
    process.exitCode = 1;
    return;
  }

  const allowAhead = process.argv.includes("--allow-ahead");
  const report = await checkDatabaseCompatibility(databaseUrl, { allowAhead });
  console.info(JSON.stringify(report));

  if (!report.compatible) {
    process.exitCode = 1;
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error(
      "Database compatibility check failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exitCode = 1;
  });
}
