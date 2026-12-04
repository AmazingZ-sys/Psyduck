import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkDatabaseCompatibility, type DatabaseClient } from "@psyduck/database";

const tempDirs: string[] = [];

function createTempMigrations(entries: Array<{ tag: string; when: number; sql: string }>): string {
  const dir = mkdtempSync(join(tmpdir(), "psyduck-migrations-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, "meta"), { recursive: true });
  writeFileSync(
    join(dir, "meta", "_journal.json"),
    JSON.stringify({
      version: "7",
      dialect: "postgresql",
      entries: entries.map((entry, idx) => ({
        idx,
        version: "7",
        when: entry.when,
        tag: entry.tag,
        breakpoints: true,
      })),
    }),
  );
  for (const entry of entries) {
    writeFileSync(join(dir, `${entry.tag}.sql`), entry.sql);
  }
  return dir;
}

function createFakeClient(options: {
  serverVersion?: string;
  serverVersionNum?: string;
  hasLedger?: boolean;
  publicTables?: string[];
  appliedRows?: Array<{ id: number; hash: string; created_at: number }>;
}): DatabaseClient {
  const serverVersion = options.serverVersion ?? "18.7";
  const serverVersionNum = options.serverVersionNum ?? "180007";
  const hasLedger = options.hasLedger ?? true;
  const publicTables = options.publicTables ?? [];
  const appliedRows = options.appliedRows ?? [];

  return {
    pool: {
      query: async (sql: string) => {
        if (sql.includes("server_version")) {
          return {
            rows: [{ server_version: serverVersion, server_version_num: serverVersionNum }],
          };
        }
        if (sql.includes("to_regclass")) {
          return { rows: [{ table_name: hasLedger ? "drizzle.__drizzle_migrations" : null }] };
        }
        if (sql.includes("pg_tables")) {
          return { rows: publicTables.map((tablename) => ({ tablename })) };
        }
        if (sql.includes("FROM drizzle.__drizzle_migrations")) {
          return { rows: appliedRows };
        }
        return { rows: [] };
      },
    } as unknown as DatabaseClient["pool"],
    db: {} as DatabaseClient["db"],
    checkConnection: async () => {},
    checkReady: async () => {},
    close: async () => {},
  };
}

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("pre-deploy database compatibility checker", () => {
  it("reports compatible on a clean fresh PostgreSQL 18 database with pending migrations", async () => {
    const dir = createTempMigrations([
      { tag: "0000_init", when: 1_700_000_000_000, sql: "CREATE TABLE t1 (id int);" },
    ]);
    const client = createFakeClient({ hasLedger: false, publicTables: [] });

    const report = await checkDatabaseCompatibility(client, { migrationsFolder: dir });

    expect(report).toMatchObject({
      compatible: true,
      mode: "deploy",
      postgresMajorVersion: 18,
      appliedCount: 0,
      targetCount: 1,
      pendingCount: 1,
      pendingTags: ["0000_init"],
      issues: [],
    });
  });

  it("rejects unmanaged schemas that have application tables without a Drizzle ledger", async () => {
    const dir = createTempMigrations([
      { tag: "0000_init", when: 1_700_000_000_000, sql: "CREATE TABLE t1 (id int);" },
    ]);
    const client = createFakeClient({ hasLedger: false, publicTables: ["projects", "posts"] });

    const report = await checkDatabaseCompatibility(client, { migrationsFolder: dir });

    expect(report.compatible).toBe(false);
    expect(report.issues.map((issue) => issue.code)).toContain("UNMANAGED_SCHEMA");
  });

  it("rejects PostgreSQL versions older than 18 and tampered migration hashes", async () => {
    const sql0 = "CREATE TABLE t1 (id int);";
    const dir = createTempMigrations([{ tag: "0000_init", when: 1_700_000_000_000, sql: sql0 }]);
    const client = createFakeClient({
      serverVersion: "16.4",
      serverVersionNum: "160004",
      hasLedger: true,
      appliedRows: [{ id: 1, hash: "0000deadbeef", created_at: 1_700_000_000_000 }],
    });

    const report = await checkDatabaseCompatibility(client, { migrationsFolder: dir });

    expect(report.compatible).toBe(false);
    expect(report.issues.map((issue) => issue.code)).toEqual([
      "POSTGRES_VERSION_UNSUPPORTED",
      "MIGRATION_HASH_MISMATCH",
    ]);
  });

  it("blocks unexpected downgrades on deploy, but allows expand-compatible rollback with allowAhead", async () => {
    const sql0 = "CREATE TABLE t1 (id int);";
    const sql1 = "ALTER TABLE t1 ADD COLUMN note text;";
    const dir = createTempMigrations([{ tag: "0000_init", when: 1_700_000_000_000, sql: sql0 }]);
    const client = createFakeClient({
      hasLedger: true,
      appliedRows: [
        { id: 1, hash: sha256(sql0), created_at: 1_700_000_000_000 },
        { id: 2, hash: sha256(sql1), created_at: 1_700_000_005_000 },
      ],
    });

    const deployReport = await checkDatabaseCompatibility(client, { migrationsFolder: dir });
    expect(deployReport.compatible).toBe(false);
    expect(deployReport.issues.map((issue) => issue.code)).toContain("DATABASE_AHEAD_OF_RELEASE");

    const rollbackReport = await checkDatabaseCompatibility(client, {
      migrationsFolder: dir,
      allowAhead: true,
    });
    expect(rollbackReport.compatible).toBe(true);
    expect(rollbackReport.mode).toBe("rollback");
  });

  it("detects out-of-order migration timestamps before running Drizzle migrate", async () => {
    const sql0 = "CREATE TABLE t1 (id int);";
    const sql1 = "ALTER TABLE t1 ADD COLUMN note text;";
    const dir = createTempMigrations([
      { tag: "0000_init", when: 1_700_000_010_000, sql: sql0 },
      { tag: "0001_older", when: 1_700_000_005_000, sql: sql1 },
    ]);
    const client = createFakeClient({
      hasLedger: true,
      appliedRows: [{ id: 1, hash: sha256(sql0), created_at: 1_700_000_010_000 }],
    });

    const report = await checkDatabaseCompatibility(client, { migrationsFolder: dir });

    expect(report.compatible).toBe(false);
    expect(report.issues.map((issue) => issue.code)).toContain("OUT_OF_ORDER_MIGRATION");
  });
});
