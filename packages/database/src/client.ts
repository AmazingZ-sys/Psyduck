import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { getExpectedMigrationCount } from "./migration-meta.js";
import { schema, type DatabaseSchema } from "./schema/index.js";

export type Database = NodePgDatabase<DatabaseSchema>;

export type DatabaseClientOptions = {
  max?: number;
  connectionTimeoutMillis?: number;
  idleTimeoutMillis?: number;
  readinessTimeoutMillis?: number;
  migrationsFolder?: string;
};

export type DatabaseClient = {
  pool: Pool;
  db: Database;
  checkConnection: () => Promise<void>;
  checkReady: () => Promise<void>;
  close: () => Promise<void>;
};

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export function createDatabase(
  connectionString: string,
  options: DatabaseClientOptions = {},
): DatabaseClient {
  const readinessTimeoutMs = options.readinessTimeoutMillis ?? 1_000;
  const poolConfig: PoolConfig = {
    connectionString,
    max: options.max ?? 10,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5_000,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30_000,
  };

  const pool = new Pool(poolConfig);
  pool.on("error", () => {
    console.error("An idle PostgreSQL connection failed.");
  });

  const db = drizzle(pool, { schema });

  async function checkConnection(): Promise<void> {
    await withTimeout(
      pool.query("SELECT 1"),
      readinessTimeoutMs,
      "PostgreSQL connectivity check timed out.",
    );
  }

  async function checkReady(): Promise<void> {
    await withTimeout(
      (async () => {
        const expectedCount = getExpectedMigrationCount(options.migrationsFolder);
        await pool.query("SELECT 1");

        if (expectedCount === 0) {
          return;
        }

        const result = await pool.query<{ applied_count: string }>(
          "SELECT COUNT(*)::text AS applied_count FROM drizzle.__drizzle_migrations",
        );
        const appliedCount = Number.parseInt(result.rows[0]?.applied_count ?? "0", 10);
        if (!Number.isFinite(appliedCount) || appliedCount < expectedCount) {
          throw new Error(
            `Database schema migrations incomplete: expected at least ${expectedCount}, found ${appliedCount}.`,
          );
        }
      })(),
      readinessTimeoutMs,
      "PostgreSQL readiness check timed out.",
    );
  }

  return {
    pool,
    db,
    checkConnection,
    checkReady,
    close(): Promise<void> {
      return pool.end();
    },
  };
}

export function connectDatabase(
  connectionString: string,
  options: DatabaseClientOptions = {},
): DatabaseClient {
  return createDatabase(connectionString, options);
}
