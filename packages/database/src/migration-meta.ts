import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type MigrationDescriptor = {
  idx: number;
  tag: string;
  when: number;
  hash: string;
};

type JournalFile = {
  entries?: Array<{
    idx: number;
    tag: string;
    when: number;
  }>;
};

export function resolveMigrationsFolder(customFolder?: string): string {
  if (customFolder) {
    return customFolder;
  }
  return fileURLToPath(new URL("../migrations", import.meta.url));
}

export function readMigrationDescriptors(customFolder?: string): MigrationDescriptor[] {
  const folder = resolveMigrationsFolder(customFolder);
  const journalPath = resolve(folder, "meta/_journal.json");
  if (!existsSync(journalPath)) {
    return [];
  }

  const parsed = JSON.parse(readFileSync(journalPath, "utf8")) as JournalFile;
  if (!Array.isArray(parsed.entries)) {
    return [];
  }

  return parsed.entries.map((entry) => {
    const sqlPath = resolve(folder, `${entry.tag}.sql`);
    if (!existsSync(sqlPath)) {
      throw new Error(`Migration SQL file missing for journal entry ${entry.tag}`);
    }
    const sql = readFileSync(sqlPath, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");
    return {
      idx: entry.idx,
      tag: entry.tag,
      when: entry.when,
      hash,
    };
  });
}

export function getExpectedMigrationCount(customFolder?: string): number {
  const folder = resolveMigrationsFolder(customFolder);
  const journalPath = resolve(folder, "meta/_journal.json");
  if (!existsSync(journalPath)) {
    return 0;
  }
  const parsed = JSON.parse(readFileSync(journalPath, "utf8")) as JournalFile;
  return Array.isArray(parsed.entries) ? parsed.entries.length : 0;
}
