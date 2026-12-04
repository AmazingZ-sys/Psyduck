import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { pathToFileURL } from "node:url";
import { and, eq } from "drizzle-orm";
import { createDatabase, type Database, type DatabaseClient } from "./client.js";
import { contentEntries, contentRevisions } from "./schema/content.js";

export type SeedOptions = {
  siteName?: string;
  siteDescription?: string;
  profileDisplayName?: string;
  profileHeadline?: string;
};

export type SeedResult = {
  created: {
    settings: boolean;
    profile: boolean;
  };
};

const DEFAULT_NAVIGATION = [
  { path: "/", label: "Home" },
  { path: "/about", label: "About" },
  { path: "/projects", label: "Projects" },
  { path: "/blog", label: "Blog" },
  { path: "/resume", label: "Resume" },
  { path: "/contact", label: "Contact" },
];

export async function seedDatabase(db: Database, options: SeedOptions = {}): Promise<SeedResult> {
  const siteName = options.siteName?.trim() || "Personal Brand Platform";
  const siteDescription =
    options.siteDescription?.trim() || "Personal brand portfolio, technical articles, and resume.";
  const profileDisplayName = options.profileDisplayName?.trim() || "Site Owner";
  const profileHeadline = options.profileHeadline?.trim() || "Software Engineer & Builder";

  return db.transaction(async (tx) => {
    let settingsCreated = false;
    let profileCreated = false;

    const existingSettings = await tx
      .select({ id: contentEntries.id })
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.kind, "settings"),
          eq(contentEntries.scope, ""),
          eq(contentEntries.slug, "default"),
        ),
      )
      .limit(1);

    if (existingSettings.length === 0) {
      const [entry] = await tx
        .insert(contentEntries)
        .values({
          kind: "settings",
          scope: "",
          slug: "default",
          version: 1,
        })
        .returning({ id: contentEntries.id });

      const [revision] = await tx
        .insert(contentRevisions)
        .values({
          entryId: entry.id,
          revisionNumber: 1,
          schemaVersion: 1,
          title: siteName,
          summary: siteDescription,
          bodyJson: null,
          payload: {
            siteName,
            siteDescription,
            defaultOgMediaId: null,
            contactFormEnabled: false,
            publicLinks: [],
            navigation: DEFAULT_NAVIGATION,
            siteIndexable: false,
          },
          sortOrder: 0,
          isFeatured: false,
        })
        .returning({ id: contentRevisions.id });

      await tx
        .update(contentEntries)
        .set({ draftRevisionId: revision.id })
        .where(eq(contentEntries.id, entry.id));

      settingsCreated = true;
    }

    const existingProfile = await tx
      .select({ id: contentEntries.id })
      .from(contentEntries)
      .where(
        and(
          eq(contentEntries.kind, "profile"),
          eq(contentEntries.scope, ""),
          eq(contentEntries.slug, "default"),
        ),
      )
      .limit(1);

    if (existingProfile.length === 0) {
      const [entry] = await tx
        .insert(contentEntries)
        .values({
          kind: "profile",
          scope: "",
          slug: "default",
          version: 1,
        })
        .returning({ id: contentEntries.id });

      const [revision] = await tx
        .insert(contentRevisions)
        .values({
          entryId: entry.id,
          revisionNumber: 1,
          schemaVersion: 1,
          title: profileDisplayName,
          summary: profileHeadline,
          bodyJson: null,
          payload: {
            displayName: profileDisplayName,
            headline: profileHeadline,
            bio: null,
            locationLabel: null,
            publicEmail: null,
            links: [],
          },
          sortOrder: 0,
          isFeatured: false,
        })
        .returning({ id: contentRevisions.id });

      await tx
        .update(contentEntries)
        .set({ draftRevisionId: revision.id })
        .where(eq(contentEntries.id, entry.id));

      profileCreated = true;
    }

    return {
      created: {
        settings: settingsCreated,
        profile: profileCreated,
      },
    };
  });
}

async function main() {
  if (existsSync(".env")) {
    loadEnvFile();
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run database seed.");
    process.exitCode = 1;
    return;
  }

  const client: DatabaseClient = createDatabase(databaseUrl);
  try {
    const result = await seedDatabase(client.db, {
      siteName: process.env.SEED_SITE_NAME,
      siteDescription: process.env.SEED_SITE_DESCRIPTION,
      profileDisplayName: process.env.SEED_PROFILE_DISPLAY_NAME,
      profileHeadline: process.env.SEED_PROFILE_HEADLINE,
    });
    console.info(
      `Database seed complete (created settings=${String(result.created.settings)}, profile=${String(result.created.profile)}).`,
    );
  } finally {
    await client.close();
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error("Database seed failed:", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
