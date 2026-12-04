import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { createDatabase, type AdminRole } from "@psyduck/database";
import { provisionAdminAccount } from "../auth/better-auth.js";

async function readPasswordFromStdin(): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const line = await rl.question("Enter administrator password (min 12 chars): ");
    return line.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  if (existsSync(".env")) {
    loadEnvFile();
  }

  const databaseUrl = process.env.DATABASE_URL;
  const email = process.env.ADMIN_EMAIL?.trim();
  const name = process.env.ADMIN_NAME?.trim() || "Site Owner";
  const roleInput = (process.env.ADMIN_ROLE?.trim() || "owner") as AdminRole;

  if (!databaseUrl) {
    console.error("DATABASE_URL is required.");
    process.exitCode = 1;
    return;
  }
  if (!email) {
    console.error("ADMIN_EMAIL is required.");
    process.exitCode = 1;
    return;
  }
  if (roleInput !== "owner" && roleInput !== "editor") {
    console.error("ADMIN_ROLE must be 'owner' or 'editor'.");
    process.exitCode = 1;
    return;
  }

  const password = process.env.ADMIN_PASSWORD || (await readPasswordFromStdin());
  if (!password) {
    console.error("Administrator password must be provided via ADMIN_PASSWORD or stdin.");
    process.exitCode = 1;
    return;
  }

  const client = createDatabase(databaseUrl);
  try {
    const result = await provisionAdminAccount(client.db, {
      email,
      name,
      password,
      role: roleInput,
    });
    console.info(
      `Provisioned administrator account (userId=${result.userId}, role=${result.role}, created=${String(result.created)}).`,
    );
  } finally {
    await client.close();
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error(
      "Administrator provisioning failed:",
      error instanceof Error ? error.message : String(error),
    );
    process.exitCode = 1;
  });
}
