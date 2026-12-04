import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkDatabaseCompatibility,
  createDatabase,
  type DatabaseClient,
  outboxEvents,
  rateLimitBuckets,
  runMigrations,
  seedDatabase,
} from "@psyduck/database";
import { eq } from "drizzle-orm";
import { createApp } from "../src/app.js";
import { provisionAdminAccount } from "../src/auth/better-auth.js";
import type { RequestLogEntry } from "../src/middleware/request-context.js";

const BASE_DB_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
const APP_ORIGIN = "http://localhost:3000";

function buildDbUrl(baseUrl: string, databaseName: string): string {
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${databaseName}`;
  return parsed.toString();
}

function extractCookieHeader(response: Response): string {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : response.headers.get("set-cookie")
        ? [response.headers.get("set-cookie")!]
        : [];

  return setCookies
    .map((cookie) => cookie.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

function createMinimalValidPdf(): Buffer {
  return Buffer.from(
    [
      "%PDF-1.4",
      "1 0 obj",
      "<< /Type /Catalog /Pages 2 0 R >>",
      "endobj",
      "2 0 obj",
      "<< /Type /Pages /Kids [] /Count 0 >>",
      "endobj",
      "trailer",
      "<< /Root 1 0 R >>",
      "%%EOF",
    ].join("\n"),
    "latin1",
  );
}

function createScriptedMaliciousPdf(): Buffer {
  return Buffer.from(
    [
      "%PDF-1.4",
      "1 0 obj",
      "<< /Type /Catalog /OpenAction << /S /JavaScript /JS (app.alert('xss')) >> >>",
      "endobj",
      "%%EOF",
    ].join("\n"),
    "latin1",
  );
}

describe.runIf(Boolean(BASE_DB_URL))("Stage 2 backend real-PostgreSQL integration", () => {
  const testDbName = `psyduck_test_${randomBytes(4).toString("hex")}`;
  const ownerPassword = `Owner-${randomBytes(12).toString("base64url")}!9`;
  const editorPassword = `Editor-${randomBytes(12).toString("base64url")}!9`;
  const ownerEmail = "owner@example.test";
  const editorEmail = "editor@example.test";
  const secretMessageBody = "Confidential synthetic contact inquiry body 998877.";

  let adminDbClient: DatabaseClient;
  let dbClient: DatabaseClient;
  let mediaDir: string;
  let app: ReturnType<typeof createApp>;
  const capturedLogs: RequestLogEntry[] = [];

  let ownerCookie = "";
  let editorCookie = "";
  let ownerUserId = "";
  let editorUserId = "";

  // Shared entity IDs across sequential lifecycle tests
  let portraitMediaId = "";
  let resumePdfMediaId = "";
  let projectCoverMediaId = "";
  let postCoverMediaId = "";
  let unusedMediaId = "";
  let projectCategoryId = "";
  let postCategoryId = "";
  let postTagId = "";
  let experienceId = "";
  let skillId = "";
  let projectId = "";
  let postId = "";
  let post2Id = "";
  let profileId = "";
  let publicationEventId = "";
  let contactMessageId = "";

  beforeAll(async () => {
    adminDbClient = createDatabase(BASE_DB_URL!);
    await adminDbClient.pool.query(`CREATE DATABASE "${testDbName}"`);

    const testDbUrl = buildDbUrl(BASE_DB_URL!, testDbName);
    dbClient = createDatabase(testDbUrl);
    mediaDir = await mkdtemp(join(tmpdir(), "psyduck-media-test-"));

    app = createApp({
      db: dbClient.db,
      checkDatabase: dbClient.checkReady,
      appOrigin: APP_ORIGIN,
      betterAuthSecret: randomBytes(32).toString("hex"),
      rateLimitSecret: randomBytes(32).toString("hex"),
      uploadSigningSecret: randomBytes(32).toString("hex"),
      mediaLocalDir: mediaDir,
      trustedProxyIpHeader: "x-real-ip",
      isProduction: false,
      serviceVersion: "1.0.0-test",
      rateLimitPolicies: {
        authLoginAccount: { policy: "auth_login_account", limit: 4, windowSeconds: 900 },
        contactEmail: { policy: "contact_email", limit: 3, windowSeconds: 900 },
      },
      logSink: (entry) => capturedLogs.push(entry),
    });
  }, 30_000);

  afterAll(async () => {
    await dbClient?.close();
    if (adminDbClient) {
      await adminDbClient.pool.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [testDbName],
      );
      await adminDbClient.pool.query(`DROP DATABASE IF EXISTS "${testDbName}"`);
      await adminDbClient.close();
    }
    if (mediaDir) {
      await rm(mediaDir, { recursive: true, force: true });
    }
  }, 30_000);

  async function req(
    path: string,
    init: {
      method?: string;
      cookie?: string;
      origin?: string | null;
      headers?: Record<string, string>;
      json?: unknown;
      body?: string | Uint8Array<ArrayBuffer>;
    } = {},
  ): Promise<Response> {
    const headers: Record<string, string> = { ...(init.headers ?? {}) };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.origin !== null) {
      headers.origin = init.origin ?? APP_ORIGIN;
    }
    let body = init.body;
    if (init.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(init.json);
    }
    return app.request(path, {
      method: init.method ?? "GET",
      headers,
      body,
    });
  }

  async function uploadAndCompleteMedia(
    cookie: string,
    kind: "image" | "pdf",
    mimeType: string,
    bytes: Buffer,
  ) {
    const initRes = await req("/api/v1/admin/media/uploads", {
      method: "POST",
      cookie,
      json: { kind, mimeType, sizeBytes: bytes.byteLength },
    });
    expect(initRes.status).toBe(201);
    expect(initRes.headers.get("location")).toMatch(/^\/api\/v1\/admin\/media\//);
    const { data: initData } = (await initRes.json()) as {
      data: { mediaId: string; uploadUrl: string; headers: Record<string, string> };
    };

    const putRes = await req(initData.uploadUrl, {
      method: "PUT",
      headers: initData.headers,
      body: new Uint8Array(bytes),
    });
    expect(putRes.status).toBe(204);

    const completeRes = await req(`/api/v1/admin/media/${initData.mediaId}/complete`, {
      method: "POST",
      cookie,
    });
    return { initData, completeRes };
  }

  it("1. verifies readiness fails before migration, succeeds after repeatable formal SQL migrations, and runs idempotent seed", async () => {
    // Before running migrations, /readyz MUST report 503 because schema migrations are not applied
    const preReady = await req("/readyz");
    expect(preReady.status).toBe(503);
    expect(await preReady.json()).toEqual({ status: "unavailable", database: "unreachable" });

    // Pre-deploy database compatibility check must pass on a fresh database
    const preCompat = await checkDatabaseCompatibility(dbClient);
    expect(preCompat.compatible).toBe(true);
    expect(preCompat.appliedCount).toBe(0);
    expect(preCompat.pendingCount).toBeGreaterThanOrEqual(1);

    // Apply formal Drizzle SQL migrations and verify repeatability
    const firstMigration = await runMigrations(dbClient);
    expect(firstMigration.expectedCount).toBeGreaterThanOrEqual(1);
    expect(firstMigration.appliedCount).toBe(firstMigration.expectedCount);

    const secondMigration = await runMigrations(dbClient);
    expect(secondMigration.appliedCount).toBe(firstMigration.appliedCount);

    // Post-migration compatibility check must report zero pending migrations and matching hashes
    const postCompat = await checkDatabaseCompatibility(dbClient);
    expect(postCompat.compatible).toBe(true);
    expect(postCompat.appliedCount).toBe(firstMigration.appliedCount);
    expect(postCompat.pendingCount).toBe(0);
    expect(postCompat.issues).toEqual([]);

    // Now /readyz MUST succeed with 200
    const postReady = await req("/readyz");
    expect(postReady.status).toBe(200);
    expect(await postReady.json()).toEqual({ status: "ready", database: "connected" });

    // Run idempotent seed twice
    const seed1 = await seedDatabase(dbClient.db, {
      siteName: "Synthetic Brand",
      siteDescription: "Synthetic brand site description",
      profileDisplayName: "Synthetic Owner",
      profileHeadline: "Principal Engineer",
    });
    expect(seed1.created).toEqual({ settings: true, profile: true });

    const seed2 = await seedDatabase(dbClient.db);
    expect(seed2.created).toEqual({ settings: false, profile: false });

    // Seed creates drafts only: public profile and settings MUST return 404 before publish
    expect((await req("/api/v1/public/profile")).status).toBe(404);
    expect((await req("/api/v1/public/settings")).status).toBe(404);
  });

  it("2. blocks public registration, rejects unauthenticated admin requests, provisions accounts, and authenticates via Better Auth", async () => {
    // Public registration MUST be disabled
    const signUpEmail = await req("/api/auth/sign-up/email", {
      method: "POST",
      json: { email: "attacker@example.test", password: "Password123456!", name: "Attacker" },
    });
    expect(signUpEmail.status).toBe(403);
    expect(await signUpEmail.json()).toMatchObject({ error: { code: "FORBIDDEN" } });

    const unlistedAuth = await req("/api/auth/forget-password", {
      method: "POST",
      json: { email: ownerEmail },
    });
    expect(unlistedAuth.status).toBe(404);

    // Unauthenticated admin routes MUST return 401
    for (const path of [
      "/api/v1/admin/session",
      "/api/v1/admin/dashboard",
      "/api/v1/admin/projects",
      "/api/v1/admin/settings",
      "/api/v1/admin/media",
      "/api/v1/admin/contact-messages",
      "/api/v1/admin/audit-logs",
      "/api/v1/admin/administrators",
      "/api/v1/admin/openapi.json",
    ]) {
      const res = await req(path);
      expect(res.status, `Expected 401 for ${path}`).toBe(401);
      expect(await res.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    }

    // Controlled admin provisioning (retryable / idempotent, no hardcoded passwords)
    const ownerProvision = await provisionAdminAccount(dbClient.db, {
      email: ownerEmail,
      name: "Site Owner",
      password: ownerPassword,
      role: "owner",
    });
    expect(ownerProvision.created).toBe(true);
    ownerUserId = ownerProvision.userId;

    const ownerProvisionRetry = await provisionAdminAccount(dbClient.db, {
      email: ownerEmail,
      name: "Site Owner",
      password: ownerPassword,
      role: "owner",
    });
    expect(ownerProvisionRetry.created).toBe(false);
    expect(ownerProvisionRetry.userId).toBe(ownerUserId);

    const editorProvision = await provisionAdminAccount(dbClient.db, {
      email: editorEmail,
      name: "Content Editor",
      password: editorPassword,
      role: "editor",
    });
    expect(editorProvision.created).toBe(true);
    editorUserId = editorProvision.userId;

    // Sign in owner via Better Auth
    const ownerSignIn = await req("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: ownerEmail, password: ownerPassword },
    });
    expect(ownerSignIn.status).toBe(200);
    expect(ownerSignIn.headers.get("cache-control")).toBe("private, no-store");
    const rawSetCookie = ownerSignIn.headers.get("set-cookie") ?? "";
    expect(rawSetCookie.toLowerCase()).toContain("httponly");
    expect(rawSetCookie.toLowerCase()).toContain("samesite=lax");
    expect(rawSetCookie.toLowerCase()).toContain("path=/");
    ownerCookie = extractCookieHeader(ownerSignIn);
    expect(ownerCookie).toContain("better-auth.session_token=");

    // Sign in editor via Better Auth
    const editorSignIn = await req("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: editorEmail, password: editorPassword },
    });
    expect(editorSignIn.status).toBe(200);
    editorCookie = extractCookieHeader(editorSignIn);

    // Check /api/auth/get-session & /api/v1/admin/session
    const baSession = await req("/api/auth/get-session", { cookie: ownerCookie });
    expect(baSession.status).toBe(200);

    const adminSessionRes = await req("/api/v1/admin/session", { cookie: ownerCookie });
    expect(adminSessionRes.status).toBe(200);
    expect(adminSessionRes.headers.get("cache-control")).toBe("private, no-store");
    expect(adminSessionRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(await adminSessionRes.json()).toMatchObject({
      data: {
        user: { id: ownerUserId, email: ownerEmail, role: "owner", status: "active" },
      },
    });

    // Reject untrusted Origin & cross-site Fetch Metadata on write
    const badOrigin = await req("/api/v1/admin/skills", {
      method: "POST",
      cookie: ownerCookie,
      origin: "https://evil.example",
      json: { slug: "ts", title: "TS", payload: { name: "TS", group: "Lang" } },
    });
    expect(badOrigin.status).toBe(403);

    const crossSite = await req("/api/v1/admin/skills", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "sec-fetch-site": "cross-site" },
      json: { slug: "ts", title: "TS", payload: { name: "TS", group: "Lang" } },
    });
    expect(crossSite.status).toBe(403);
  });

  it("3. enforces login rate limiting backed by PostgreSQL without storing raw email", async () => {
    const rateEmail = "ratelimit-target@example.test";
    for (let i = 0; i < 4; i++) {
      const attempt = await req("/api/auth/sign-in/email", {
        method: "POST",
        json: { email: rateEmail, password: "WrongPassword123!" },
      });
      expect(attempt.status).toBe(401);
    }

    const blocked = await req("/api/auth/sign-in/email", {
      method: "POST",
      json: { email: rateEmail, password: "WrongPassword123!" },
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(await blocked.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });

    // Confirm raw email is NOT stored in rate_limit_buckets
    const buckets = await dbClient.db.select().from(rateLimitBuckets);
    expect(buckets.length).toBeGreaterThan(0);
    for (const bucket of buckets) {
      expect(bucket.keyHash).not.toContain(rateEmail);
    }
  });

  it("4. enforces strict RBAC between editor and owner", async () => {
    // Editor dashboard receives contactMessages: null; Owner receives counts object
    const editorDash = await req("/api/v1/admin/dashboard", { cookie: editorCookie });
    expect(editorDash.status).toBe(200);
    const editorDashBody = (await editorDash.json()) as {
      data: { counts: { contactMessages: unknown } };
    };
    expect(editorDashBody.data.counts.contactMessages).toBeNull();

    const ownerDash = await req("/api/v1/admin/dashboard", { cookie: ownerCookie });
    expect(ownerDash.status).toBe(200);
    const ownerDashBody = (await ownerDash.json()) as {
      data: { counts: { contactMessages: { new: number; read: number; archived: number } } };
    };
    expect(ownerDashBody.data.counts.contactMessages).toEqual({ new: 0, read: 0, archived: 0 });

    // Editor MUST receive 403 on owner-only endpoints
    for (const path of [
      "/api/v1/admin/openapi.json",
      "/api/v1/admin/settings",
      "/api/v1/admin/contact-messages",
      "/api/v1/admin/audit-logs",
      "/api/v1/admin/administrators",
    ]) {
      const res = await req(path, { cookie: editorCookie });
      expect(res.status, `Expected 403 for editor on ${path}`).toBe(403);
    }
  });

  it("5. validates real media upload pipeline (images, EXIF strip, variants, PDF safety, Range, visibility, deletion)", async () => {
    const validPng = await sharp({
      create: { width: 640, height: 480, channels: 3, background: { r: 30, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();

    // Editor uploads portrait image -> completes with 3 variants
    const portraitUpload = await uploadAndCompleteMedia(
      editorCookie,
      "image",
      "image/png",
      validPng,
    );
    expect(portraitUpload.completeRes.status).toBe(200);
    const portraitDto = (await portraitUpload.completeRes.json()) as {
      data: {
        id: string;
        state: string;
        variants: string[];
        width: number;
        height: number;
        version: number;
      };
    };
    portraitMediaId = portraitDto.data.id;
    expect(portraitDto.data.state).toBe("ready");
    expect(portraitDto.data.width).toBe(640);
    expect(portraitDto.data.height).toBe(480);
    expect(portraitDto.data.variants).toEqual(["original", "display", "thumbnail"]);

    // Idempotent second call to /complete returns the same ready asset
    const idempotentComplete = await req(`/api/v1/admin/media/${portraitMediaId}/complete`, {
      method: "POST",
      cookie: editorCookie,
    });
    expect(idempotentComplete.status).toBe(200);

    // Editor can update altText on their own media, but CANNOT change visibility
    const etag1 = portraitUpload.completeRes.headers.get("etag")!;
    const editorVisibilityBlocked = await req(`/api/v1/admin/media/${portraitMediaId}`, {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": etag1 },
      json: { visibility: "public_eligible" },
    });
    expect(editorVisibilityBlocked.status).toBe(403);

    const editorAltOk = await req(`/api/v1/admin/media/${portraitMediaId}`, {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": etag1 },
      json: { altText: "Portrait photo" },
    });
    expect(editorAltOk.status).toBe(200);
    const etag2 = editorAltOk.headers.get("etag")!;

    // Owner approves portrait as public_eligible
    const ownerApprove = await req(`/api/v1/admin/media/${portraitMediaId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": etag2 },
      json: { visibility: "public_eligible" },
    });
    expect(ownerApprove.status).toBe(200);

    // Even though public_eligible, unreferenced media MUST return 404 publicly!
    expect((await req(`/api/v1/public/media/${portraitMediaId}/display`)).status).toBe(404);
    // Authenticated admin CAN preview the file via /admin/media/{id}/file
    const adminFile = await req(`/api/v1/admin/media/${portraitMediaId}/file?variant=thumbnail`, {
      cookie: editorCookie,
    });
    expect(adminFile.status).toBe(200);
    expect(adminFile.headers.get("content-type")).toBe("image/webp");
    expect(adminFile.headers.get("cache-control")).toBe("private, no-store");

    // Spoofed image (plain text uploaded as image/png) MUST be rejected with 415
    const spoofedUpload = await uploadAndCompleteMedia(
      ownerCookie,
      "image",
      "image/png",
      Buffer.from("<html><script>alert(1)</script></html>", "utf8"),
    );
    expect(spoofedUpload.completeRes.status).toBe(415);

    // Malicious scripted PDF MUST be rejected with 415
    const badPdfUpload = await uploadAndCompleteMedia(
      ownerCookie,
      "pdf",
      "application/pdf",
      createScriptedMaliciousPdf(),
    );
    expect(badPdfUpload.completeRes.status).toBe(415);

    // Valid PDF upload succeeds and owner marks public_eligible
    const validPdf = createMinimalValidPdf();
    const pdfUpload = await uploadAndCompleteMedia(ownerCookie, "pdf", "application/pdf", validPdf);
    expect(pdfUpload.completeRes.status).toBe(200);
    resumePdfMediaId = pdfUpload.initData.mediaId;
    const pdfEtag = pdfUpload.completeRes.headers.get("etag")!;
    expect(
      (
        await req(`/api/v1/admin/media/${resumePdfMediaId}`, {
          method: "PATCH",
          cookie: ownerCookie,
          headers: { "if-match": pdfEtag },
          json: { visibility: "public_eligible", altText: "Resume PDF" },
        })
      ).status,
    ).toBe(200);

    // Upload additional images for project cover, post cover, and an unused asset to test DELETE
    const projCover = await uploadAndCompleteMedia(ownerCookie, "image", "image/png", validPng);
    projectCoverMediaId = projCover.initData.mediaId;
    await req(`/api/v1/admin/media/${projectCoverMediaId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": projCover.completeRes.headers.get("etag")! },
      json: { visibility: "public_eligible", altText: "Project cover" },
    });

    const postCover = await uploadAndCompleteMedia(ownerCookie, "image", "image/png", validPng);
    postCoverMediaId = postCover.initData.mediaId;
    await req(`/api/v1/admin/media/${postCoverMediaId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": postCover.completeRes.headers.get("etag")! },
      json: { visibility: "public_eligible", altText: "Post cover" },
    });

    const unused = await uploadAndCompleteMedia(ownerCookie, "image", "image/png", validPng);
    unusedMediaId = unused.initData.mediaId;
    const unusedEtag = unused.completeRes.headers.get("etag")!;

    // Editor cannot delete media; owner can delete unused media
    expect(
      (
        await req(`/api/v1/admin/media/${unusedMediaId}`, {
          method: "DELETE",
          cookie: editorCookie,
          headers: { "if-match": unusedEtag },
        })
      ).status,
    ).toBe(403);

    expect(
      (
        await req(`/api/v1/admin/media/${unusedMediaId}`, {
          method: "DELETE",
          cookie: ownerCookie,
          headers: { "if-match": unusedEtag },
        })
      ).status,
    ).toBe(204);

    // Media list & detail routes
    const mediaList = await req("/api/v1/admin/media?state=ready", { cookie: ownerCookie });
    expect(mediaList.status).toBe(200);
    const mediaListBody = (await mediaList.json()) as {
      data: unknown[];
      pagination: { total: number };
    };
    expect(mediaListBody.pagination.total).toBe(4);

    const mediaDetail = await req(`/api/v1/admin/media/${portraitMediaId}`, {
      cookie: ownerCookie,
    });
    expect(mediaDetail.status).toBe(200);
    expect(mediaDetail.headers.get("etag")).toMatch(/^"v\d+"$/);
  });

  it("6. executes full content lifecycle (singletons, taxonomies, experiences, skills, projects, posts, SEO, concurrency, public APIs & media)", async () => {
    // --- PROFILE SINGLETON ---
    const getProf = await req("/api/v1/admin/profile", { cookie: editorCookie });
    expect(getProf.status).toBe(200);
    const profDetail = (await getProf.json()) as { data: { id: string } };
    profileId = profDetail.data.id;
    const profEtag1 = getProf.headers.get("etag")!;

    // Missing If-Match -> 428; Stale If-Match -> 412
    expect(
      (
        await req("/api/v1/admin/profile", {
          method: "PATCH",
          cookie: editorCookie,
          json: { headline: "Updated Headline" },
        })
      ).status,
    ).toBe(428);

    expect(
      (
        await req("/api/v1/admin/profile", {
          method: "PATCH",
          cookie: editorCookie,
          headers: { "if-match": '"v999"' },
          json: { headline: "Updated Headline" },
        })
      ).status,
    ).toBe(412);

    const patchProf = await req("/api/v1/admin/profile", {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": profEtag1 },
      json: {
        displayName: "Alex Synthetic",
        headline: "Full-Stack Systems Architect",
        bio: "Building resilient web platforms.",
        locationLabel: "Remote",
        publicEmail: "hello@example.test",
        links: [{ label: "GitHub", url: "https://github.com/example" }],
        media: [
          { mediaId: portraitMediaId, purpose: "portrait" },
          { mediaId: resumePdfMediaId, purpose: "resume_pdf" },
        ],
      },
    });
    expect(patchProf.status).toBe(200);
    const profEtag2 = patchProf.headers.get("etag")!;

    // Preview profile works for editor
    const profPreview = await req("/api/v1/admin/profile/preview", { cookie: editorCookie });
    expect(profPreview.status).toBe(200);
    expect(profPreview.headers.get("cache-control")).toBe("private, no-store");
    expect(profPreview.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    // Editor cannot publish profile -> 403
    expect(
      (
        await req("/api/v1/admin/profile/publish", {
          method: "POST",
          cookie: editorCookie,
          headers: { "if-match": profEtag2 },
          json: { reviewConfirmed: true },
        })
      ).status,
    ).toBe(403);

    // Owner publishes profile
    const pubProf = await req("/api/v1/admin/profile/publish", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": profEtag2 },
      json: { reviewConfirmed: true },
    });
    expect(pubProf.status).toBe(200);

    // Now public /profile AND referenced portrait + PDF (with Range 206 & 416) work anonymously!
    const publicProfileRes = await req("/api/v1/public/profile");
    expect(publicProfileRes.status).toBe(200);
    const publicProfileBody = (await publicProfileRes.json()) as {
      data: { displayName: string; portrait: { url: string }; resumePdf: { url: string } };
    };
    expect(publicProfileBody.data.displayName).toBe("Alex Synthetic");
    expect(publicProfileBody.data.portrait.url).toBe(
      `/api/v1/public/media/${portraitMediaId}/display`,
    );
    expect(publicProfileBody.data.resumePdf.url).toBe(
      `/api/v1/public/media/${resumePdfMediaId}/original`,
    );

    const publicPortrait = await req(publicProfileBody.data.portrait.url);
    expect(publicPortrait.status).toBe(200);
    expect(publicPortrait.headers.get("content-type")).toBe("image/webp");

    const publicPdfFull = await req(publicProfileBody.data.resumePdf.url);
    expect(publicPdfFull.status).toBe(200);
    expect(publicPdfFull.headers.get("content-type")).toBe("application/pdf");
    expect(publicPdfFull.headers.get("content-disposition")).toContain("attachment");

    const publicPdfRange = await req(publicProfileBody.data.resumePdf.url, {
      headers: { range: "bytes=0-7" },
    });
    expect(publicPdfRange.status).toBe(206);
    expect(await publicPdfRange.text()).toBe("%PDF-1.4");

    const publicPdfBadRange = await req(publicProfileBody.data.resumePdf.url, {
      headers: { range: "bytes=99999-100000" },
    });
    expect(publicPdfBadRange.status).toBe(416);

    // --- SETTINGS SINGLETON ---
    const getSettings = await req("/api/v1/admin/settings", { cookie: ownerCookie });
    expect(getSettings.status).toBe(200);
    const settingsEtag1 = getSettings.headers.get("etag")!;

    const patchSettings = await req("/api/v1/admin/settings", {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": settingsEtag1 },
      json: {
        siteName: "Alex Synthetic Portfolio",
        siteDescription: "Engineering portfolio and technical notes.",
        contactFormEnabled: true,
        siteIndexable: true,
        navigation: [
          { path: "/", label: "Home" },
          { path: "/projects", label: "Projects" },
          { path: "/blog", label: "Blog" },
        ],
      },
    });
    expect(patchSettings.status).toBe(200);
    const settingsEtag2 = patchSettings.headers.get("etag")!;

    expect((await req("/api/v1/admin/settings/preview", { cookie: ownerCookie })).status).toBe(200);
    expect(
      (
        await req("/api/v1/admin/settings/publish", {
          method: "POST",
          cookie: ownerCookie,
          headers: { "if-match": settingsEtag2 },
          json: { reviewConfirmed: true },
        })
      ).status,
    ).toBe(200);

    const publicSettings = await req("/api/v1/public/settings");
    expect(publicSettings.status).toBe(200);
    expect(await publicSettings.json()).toMatchObject({
      data: {
        siteName: "Alex Synthetic Portfolio",
        contactFormEnabled: true,
        siteIndexable: true,
      },
    });

    // --- TAXONOMIES (categories & tags) ---
    const createProjCat = await req("/api/v1/admin/categories", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "web-platforms",
        scope: "project",
        title: "Web Platforms",
        payload: { label: "Web Platforms", description: "Full-stack platforms" },
      },
    });
    expect(createProjCat.status).toBe(201);
    projectCategoryId = ((await createProjCat.json()) as { data: { id: string } }).data.id;
    expect(
      (
        await req(`/api/v1/admin/categories/${projectCategoryId}/publish`, {
          method: "POST",
          cookie: ownerCookie,
          headers: { "if-match": createProjCat.headers.get("etag")! },
          json: { reviewConfirmed: true },
        })
      ).status,
    ).toBe(200);

    const createPostCat = await req("/api/v1/admin/categories", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "architecture",
        scope: "post",
        title: "Architecture",
        payload: { label: "Architecture", description: "Systems design" },
      },
    });
    expect(createPostCat.status).toBe(201);
    postCategoryId = ((await createPostCat.json()) as { data: { id: string } }).data.id;
    await req(`/api/v1/admin/categories/${postCategoryId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": createPostCat.headers.get("etag")! },
      json: { reviewConfirmed: true },
    });

    const createPostTag = await req("/api/v1/admin/tags", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "postgresql",
        scope: "post",
        title: "PostgreSQL",
        payload: { label: "PostgreSQL", description: "Relational databases" },
      },
    });
    expect(createPostTag.status).toBe(201);
    postTagId = ((await createPostTag.json()) as { data: { id: string } }).data.id;
    await req(`/api/v1/admin/tags/${postTagId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": createPostTag.headers.get("etag")! },
      json: { reviewConfirmed: true },
    });

    expect((await req("/api/v1/public/categories?scope=project")).status).toBe(200);
    expect((await req("/api/v1/public/tags?scope=post")).status).toBe(200);

    // --- EXPERIENCES & SKILLS ---
    const createExp = await req("/api/v1/admin/experiences", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "acme-staff",
        title: "Acme Corp",
        payload: {
          organizationName: "Acme Corp",
          jobTitle: "Staff Engineer",
          startDate: "2024-01",
          endDate: null,
          highlights: ["Designed modular Hono backend"],
        },
      },
    });
    expect(createExp.status).toBe(201);
    experienceId = ((await createExp.json()) as { data: { id: string } }).data.id;
    await req(`/api/v1/admin/experiences/${experienceId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": createExp.headers.get("etag")! },
      json: { reviewConfirmed: true },
    });
    const pubExp = await req("/api/v1/public/experiences");
    expect(pubExp.status).toBe(200);
    expect(((await pubExp.json()) as { data: unknown[] }).data).toHaveLength(1);

    const createSkill = await req("/api/v1/admin/skills", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "typescript",
        title: "TypeScript",
        payload: { name: "TypeScript", group: "Languages", description: "Strict full-stack TS" },
      },
    });
    expect(createSkill.status).toBe(201);
    skillId = ((await createSkill.json()) as { data: { id: string } }).data.id;
    await req(`/api/v1/admin/skills/${skillId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": createSkill.headers.get("etag")! },
      json: { reviewConfirmed: true },
    });
    const pubSkills = await req("/api/v1/public/skills?group=Languages");
    expect(pubSkills.status).toBe(200);
    expect(((await pubSkills.json()) as { data: unknown[] }).data).toHaveLength(1);

    // --- PROJECT CRUD, SEO, REVIEW_REF, PUBLISH, SECOND EDIT, PUBLIC ISOLATION ---
    const createProj = await req("/api/v1/admin/projects", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "synthetic-platform",
        title: "Synthetic Platform",
        summary: "An open architecture demonstration.",
        featured: true,
        taxonomyIds: [projectCategoryId],
        media: [{ mediaId: projectCoverMediaId, purpose: "cover" }],
        payload: {
          role: "Lead Architect",
          period: "2025",
          stack: ["TypeScript", "Hono", "PostgreSQL"],
          context: "Synthetic case study for backend verification.",
          responsibilities: ["API design", "Database schema"],
          architecture: "Layered monorepo with outbox sync.",
          challenges: ["Concurrency safety"],
          outcomes: ["Zero-downtime migrations"],
          links: [{ label: "Live Demo", url: "https://example.com/demo" }],
          videos: [
            {
              title: "Architecture Walkthrough",
              url: "https://example.com/demo.mp4",
              posterMediaId: projectCoverMediaId,
              caption: "Short interactive clip",
            },
          ],
        },
      },
    });
    expect(createProj.status).toBe(201);
    projectId = ((await createProj.json()) as { data: { id: string } }).data.id;
    let projEtag = createProj.headers.get("etag")!;

    // Draft MUST NOT appear on public routes
    expect((await req("/api/v1/public/projects/synthetic-platform")).status).toBe(404);
    expect(
      ((await (await req("/api/v1/public/projects")).json()) as { data: unknown[] }).data,
    ).toHaveLength(0);

    // Admin preview & SEO update
    expect(
      (await req(`/api/v1/admin/projects/${projectId}/preview`, { cookie: editorCookie })).status,
    ).toBe(200);
    const getSeo = await req(`/api/v1/admin/projects/${projectId}/seo`, { cookie: editorCookie });
    expect(getSeo.status).toBe(200);
    const patchSeo = await req(`/api/v1/admin/projects/${projectId}/seo`, {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": projEtag },
      json: {
        metaTitle: "Synthetic Platform — Case Study",
        metaDescription: "SEO description for synthetic platform.",
        ogMediaId: projectCoverMediaId,
        indexPolicy: "index",
      },
    });
    expect(patchSeo.status).toBe(200);
    projEtag = patchSeo.headers.get("etag")!;

    // Publishing project WITHOUT reviewRef MUST fail 422
    const pubNoRef = await req(`/api/v1/admin/projects/${projectId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": projEtag },
      json: { reviewConfirmed: true },
    });
    expect(pubNoRef.status).toBe(422);

    // Publishing WITH reviewRef succeeds and emits outbox event
    const pubProj = await req(`/api/v1/admin/projects/${projectId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": projEtag },
      json: { reviewConfirmed: true, reviewRef: "REV-2026-001" },
    });
    expect(pubProj.status).toBe(200);
    projEtag = pubProj.headers.get("etag")!;
    const pubProjBody = (await pubProj.json()) as {
      data: { publishedRevisionId: string; eventId: string; syncStatus: string; status: string };
    };
    expect(pubProjBody.data.status).toBe("published");
    expect(pubProjBody.data.syncStatus).toBe("pending");
    publicationEventId = pubProjBody.data.eventId;

    // Public project list & detail serve approved fields ONLY (no reviewRef!)
    const publicProjList = await req(
      "/api/v1/public/projects?category=web-platforms&featured=true",
    );
    expect(publicProjList.status).toBe(200);
    expect(((await publicProjList.json()) as { data: unknown[] }).data).toHaveLength(1);

    const publicProjDetail = await req("/api/v1/public/projects/synthetic-platform");
    expect(publicProjDetail.status).toBe(200);
    const publicProjJson = (await publicProjDetail.json()) as {
      data: Record<string, unknown>;
    };
    expect(publicProjJson.data.title).toBe("Synthetic Platform");
    expect(publicProjJson.data.videos).toEqual([
      {
        title: "Architecture Walkthrough",
        url: "https://example.com/demo.mp4",
        posterMediaId: projectCoverMediaId,
        caption: "Short interactive clip",
      },
    ]);
    expect(JSON.stringify(publicProjJson)).not.toContain("REV-2026-001");

    // Second edit creates a draft while keeping public version unchanged!
    const editPublishedProj = await req(`/api/v1/admin/projects/${projectId}`, {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": projEtag },
      json: { title: "Synthetic Platform Draft V2" },
    });
    expect(editPublishedProj.status).toBe(200);
    projEtag = editPublishedProj.headers.get("etag")!;
    expect(await editPublishedProj.json()).toMatchObject({
      data: { status: "published", hasDraftChanges: true, title: "Synthetic Platform Draft V2" },
    });

    // Public endpoint STILL returns V1 title!
    expect(
      (
        (await (await req("/api/v1/public/projects/synthetic-platform")).json()) as {
          data: { title: string };
        }
      ).data.title,
    ).toBe("Synthetic Platform");

    // Changing slug after first publication MUST fail with 409
    const renameSlug = await req(`/api/v1/admin/projects/${projectId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": projEtag },
      json: { slug: "renamed-after-publish" },
    });
    expect(renameSlug.status).toBe(409);

    // Deleting a currently published project MUST fail with 409 (must archive first)
    const delPublished = await req(`/api/v1/admin/projects/${projectId}`, {
      method: "DELETE",
      cookie: ownerCookie,
      headers: { "if-match": projEtag },
    });
    expect(delPublished.status).toBe(409);

    // Archiving a referenced taxonomy MUST fail with 409
    const catDetail = await req(`/api/v1/admin/categories/${projectCategoryId}`, {
      cookie: ownerCookie,
    });
    const archiveUsedCat = await req(`/api/v1/admin/categories/${projectCategoryId}/archive`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": catDetail.headers.get("etag")! },
      json: {},
    });
    expect(archiveUsedCat.status).toBe(409);

    // --- POSTS, AUTHOR GUARD, RELATED POSTS, SITEMAP, ARCHIVE, RESTORE, DELETE ---
    const postBody = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Transactional Outbox" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "How to coordinate PostgreSQL commits with cache revalidation." },
          ],
        },
      ],
    };

    const createPost1 = await req("/api/v1/admin/posts", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "outbox-patterns",
        title: "Outbox Patterns in PostgreSQL",
        summary: "Reliable event publishing.",
        authorEntryId: profileId,
        taxonomyIds: [postCategoryId, postTagId],
        media: [{ mediaId: postCoverMediaId, purpose: "cover" }],
        body: postBody,
        payload: {},
      },
    });
    expect(createPost1.status).toBe(201);
    postId = ((await createPost1.json()) as { data: { id: string } }).data.id;
    let postEtag = createPost1.headers.get("etag")!;

    const pubPost1 = await req(`/api/v1/admin/posts/${postId}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": postEtag },
      json: { reviewConfirmed: true, reviewRef: "REV-POST-001" },
    });
    expect(pubPost1.status).toBe(200);
    postEtag = pubPost1.headers.get("etag")!;

    // Create and publish second related post sharing tag/category
    const createPost2 = await req("/api/v1/admin/posts", {
      method: "POST",
      cookie: editorCookie,
      json: {
        slug: "postgres-indexing",
        title: "PostgreSQL Indexing Notes",
        summary: "Partial indexes and keyset pagination.",
        authorEntryId: profileId,
        taxonomyIds: [postTagId],
        body: postBody,
        payload: {},
      },
    });
    expect(createPost2.status).toBe(201);
    post2Id = ((await createPost2.json()) as { data: { id: string } }).data.id;
    await req(`/api/v1/admin/posts/${post2Id}/publish`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": createPost2.headers.get("etag")! },
      json: { reviewConfirmed: true, reviewRef: "REV-POST-002" },
    });

    // Public posts list, detail (with TOC headings), related posts, and sitemap
    expect((await req("/api/v1/public/posts?category=architecture&tag=postgresql")).status).toBe(
      200,
    );
    const pubPostDetail = await req("/api/v1/public/posts/outbox-patterns");
    expect(pubPostDetail.status).toBe(200);
    expect(await pubPostDetail.json()).toMatchObject({
      data: {
        slug: "outbox-patterns",
        headings: [{ id: "transactional-outbox", level: 2, text: "Transactional Outbox" }],
        author: { displayName: "Alex Synthetic" },
      },
    });

    const relatedRes = await req("/api/v1/public/posts/outbox-patterns/related?limit=3");
    expect(relatedRes.status).toBe(200);
    const relatedBody = (await relatedRes.json()) as { data: Array<{ slug: string }> };
    expect(relatedBody.data.map((p) => p.slug)).toEqual(["postgres-indexing"]);

    const sitemapPage1 = await req("/api/v1/public/sitemap?limit=2");
    expect(sitemapPage1.status).toBe(200);
    const sitemap1Body = (await sitemapPage1.json()) as {
      data: Array<{ kind: string; slug: string }>;
      nextCursor: string | null;
    };
    expect(sitemap1Body.data).toHaveLength(2);
    expect(sitemap1Body.nextCursor).toBeTruthy();

    const sitemapPage2 = await req(
      `/api/v1/public/sitemap?limit=2&cursor=${sitemap1Body.nextCursor}`,
    );
    expect(sitemapPage2.status).toBe(200);
    const sitemap2Body = (await sitemapPage2.json()) as {
      data: Array<{ kind: string; slug: string }>;
      nextCursor: string | null;
    };
    expect(sitemap2Body.data).toHaveLength(1);
    expect(sitemap2Body.nextCursor).toBeNull();

    // Archiving profile while published posts reference it MUST return 409!
    const currentProf = await req("/api/v1/admin/profile", { cookie: ownerCookie });
    const archiveUsedProfile = await req("/api/v1/admin/profile/archive", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": currentProf.headers.get("etag")! },
      json: {},
    });
    expect(archiveUsedProfile.status).toBe(409);

    // Public cover of post1 works now; after archiving post1, BOTH post1 AND postCoverMediaId return 404!
    expect((await req(`/api/v1/public/media/${postCoverMediaId}/display`)).status).toBe(200);

    const archivePost1 = await req(`/api/v1/admin/posts/${postId}/archive`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": postEtag },
      json: {},
    });
    expect(archivePost1.status).toBe(200);
    postEtag = archivePost1.headers.get("etag")!;

    expect((await req("/api/v1/public/posts/outbox-patterns")).status).toBe(404);
    expect((await req(`/api/v1/public/media/${postCoverMediaId}/display`)).status).toBe(404);

    // Restore archived post -> draft, then delete -> 204
    const restorePost1 = await req(`/api/v1/admin/posts/${postId}/restore`, {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": postEtag },
      json: {},
    });
    expect(restorePost1.status).toBe(200);
    postEtag = restorePost1.headers.get("etag")!;
    expect(await restorePost1.json()).toMatchObject({ data: { status: "draft", eventId: null } });

    const deletePost1 = await req(`/api/v1/admin/posts/${postId}`, {
      method: "DELETE",
      cookie: ownerCookie,
      headers: { "if-match": postEtag },
    });
    expect(deletePost1.status).toBe(204);
    expect((await req(`/api/v1/admin/posts/${postId}`, { cookie: ownerCookie })).status).toBe(404);

    // Admin list filtering & sorting
    const adminList = await req(
      "/api/v1/admin/projects?status=published&hasDraftChanges=true&q=Synthetic",
      {
        cookie: ownerCookie,
      },
    );
    expect(adminList.status).toBe(200);
    expect(((await adminList.json()) as { data: unknown[] }).data).toHaveLength(1);

    // Exercise post SEO endpoint, remaining collection lists/details/patches, and settings archive/restore
    const post2Detail = await req(`/api/v1/admin/posts/${post2Id}`, { cookie: editorCookie });
    expect(post2Detail.status).toBe(200);
    const post2SeoGet = await req(`/api/v1/admin/posts/${post2Id}/seo`, { cookie: editorCookie });
    expect(post2SeoGet.status).toBe(200);
    const post2SeoPatch = await req(`/api/v1/admin/posts/${post2Id}/seo`, {
      method: "PATCH",
      cookie: editorCookie,
      headers: { "if-match": post2Detail.headers.get("etag")! },
      json: { metaTitle: "PostgreSQL Indexing — Deep Dive", indexPolicy: "index" },
    });
    expect(post2SeoPatch.status).toBe(200);

    for (const collection of ["experiences", "skills", "posts", "categories", "tags"]) {
      const res = await req(`/api/v1/admin/${collection}`, { cookie: editorCookie });
      expect(res.status, `Expected 200 listing /admin/${collection}`).toBe(200);
    }

    // Archive and restore settings -> when archived, public /settings returns 404 and /sitemap returns []
    const currentSettings = await req("/api/v1/admin/settings", { cookie: ownerCookie });
    const archiveSettings = await req("/api/v1/admin/settings/archive", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": currentSettings.headers.get("etag")! },
      json: {},
    });
    expect(archiveSettings.status).toBe(200);
    expect((await req("/api/v1/public/settings")).status).toBe(404);
    expect(await (await req("/api/v1/public/sitemap")).json()).toEqual({
      data: [],
      nextCursor: null,
    });

    const restoreSettings = await req("/api/v1/admin/settings/restore", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": archiveSettings.headers.get("etag")! },
      json: {},
    });
    expect(restoreSettings.status).toBe(200);
    const republishSettings = await req("/api/v1/admin/settings/publish", {
      method: "POST",
      cookie: ownerCookie,
      headers: { "if-match": restoreSettings.headers.get("etag")! },
      json: { reviewConfirmed: true },
    });
    expect(republishSettings.status).toBe(200);
  });

  it("7. handles public contact form idempotency, rate limiting, owner management, audit logs, and publication event retry", async () => {
    const idempotencyKey = `idem-${randomBytes(12).toString("hex")}`;
    const payload = {
      name: "Visitor One",
      email: "visitor@example.test",
      subject: "Collaboration Inquiry",
      message: secretMessageBody,
    };

    // Missing Origin rejected -> 403
    const noOrigin = await req("/api/v1/public/contact-messages", {
      method: "POST",
      origin: null,
      headers: { "idempotency-key": idempotencyKey },
      json: payload,
    });
    expect(noOrigin.status).toBe(403);

    // Valid submit -> 202 without echoing PII
    const submit1 = await req("/api/v1/public/contact-messages", {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey, "x-real-ip": "203.0.113.10" },
      json: payload,
    });
    expect(submit1.status).toBe(202);
    expect(await submit1.json()).toEqual({ data: { accepted: true } });

    // Identical retry with same Idempotency-Key -> 202
    const submitRetry = await req("/api/v1/public/contact-messages", {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey, "x-real-ip": "203.0.113.10" },
      json: payload,
    });
    expect(submitRetry.status).toBe(202);

    // Same Idempotency-Key with mutated payload -> 409 CONFLICT
    const submitConflict = await req("/api/v1/public/contact-messages", {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey, "x-real-ip": "203.0.113.10" },
      json: { ...payload, subject: "Altered Subject" },
    });
    expect(submitConflict.status).toBe(409);

    // 4th attempt for same email triggers 429 RATE_LIMITED (limit is 3 in test config)
    const rateBlocked = await req("/api/v1/public/contact-messages", {
      method: "POST",
      headers: { "idempotency-key": `idem-${randomBytes(12).toString("hex")}` },
      json: payload,
    });
    expect(rateBlocked.status).toBe(429);
    expect(Number(rateBlocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);

    // Owner reads, marks read, and deletes contact message
    const listMsgs = await req("/api/v1/admin/contact-messages?status=new", {
      cookie: ownerCookie,
    });
    expect(listMsgs.status).toBe(200);
    const listMsgsBody = (await listMsgs.json()) as { data: Array<{ id: string }> };
    expect(listMsgsBody.data).toHaveLength(1);
    contactMessageId = listMsgsBody.data[0].id;

    const getMsg = await req(`/api/v1/admin/contact-messages/${contactMessageId}`, {
      cookie: ownerCookie,
    });
    expect(getMsg.status).toBe(200);
    let msgEtag = getMsg.headers.get("etag")!;

    const patchMsg = await req(`/api/v1/admin/contact-messages/${contactMessageId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      headers: { "if-match": msgEtag },
      json: { status: "read" },
    });
    expect(patchMsg.status).toBe(200);
    msgEtag = patchMsg.headers.get("etag")!;

    const delMsg = await req(`/api/v1/admin/contact-messages/${contactMessageId}`, {
      method: "DELETE",
      cookie: ownerCookie,
      headers: { "if-match": msgEtag },
    });
    expect(delMsg.status).toBe(204);

    // Audit logs contain publication reviewRef and contact actions WITHOUT message content or email!
    const auditRes = await req("/api/v1/admin/audit-logs?pageSize=50", { cookie: ownerCookie });
    expect(auditRes.status).toBe(200);
    const auditBody = (await auditRes.json()) as {
      data: Array<{ action: string; metadata: Record<string, unknown> }>;
    };
    const auditSerialized = JSON.stringify(auditBody);
    expect(auditSerialized).toContain("REV-2026-001");
    expect(auditSerialized).not.toContain(secretMessageBody);
    expect(auditSerialized).not.toContain("visitor@example.test");

    // Publication event read + retry (works while pending/failed, 409 once delivered)
    const getEvent = await req(`/api/v1/admin/publication-events/${publicationEventId}`, {
      cookie: ownerCookie,
    });
    expect(getEvent.status).toBe(200);

    const retryPending = await req(`/api/v1/admin/publication-events/${publicationEventId}/retry`, {
      method: "POST",
      cookie: ownerCookie,
    });
    expect(retryPending.status).toBe(200);

    await dbClient.db
      .update(outboxEvents)
      .set({ status: "delivered", deliveredAt: new Date() })
      .where(eq(outboxEvents.id, publicationEventId));

    const retryDelivered = await req(
      `/api/v1/admin/publication-events/${publicationEventId}/retry`,
      {
        method: "POST",
        cookie: ownerCookie,
      },
    );
    expect(retryDelivered.status).toBe(409);
  });

  it("8. manages administrators, protects last active owner, revokes sessions on disable, verifies Admin OpenAPI & redaction in logs", async () => {
    // Owner OpenAPI contract contains admin endpoints + sessionCookie security scheme
    const adminOpenApi = await req("/api/v1/admin/openapi.json", { cookie: ownerCookie });
    expect(adminOpenApi.status).toBe(200);
    const adminDoc = (await adminOpenApi.json()) as {
      openapi: string;
      components: { securitySchemes: Record<string, unknown> };
      paths: Record<string, unknown>;
    };
    expect(adminDoc.openapi).toBe("3.1.0");
    expect(adminDoc.components.securitySchemes).toHaveProperty("sessionCookie");
    expect(adminDoc.paths).toHaveProperty("/api/v1/admin/session");
    expect(adminDoc.paths).toHaveProperty("/api/v1/admin/dashboard");
    expect(adminDoc.paths).toHaveProperty("/api/v1/admin/{resource}/{id}/publish");
    expect(adminDoc.paths).toHaveProperty("/api/v1/admin/media/uploads");

    // List administrators
    const listAdmins = await req("/api/v1/admin/administrators", { cookie: ownerCookie });
    expect(listAdmins.status).toBe(200);
    expect(((await listAdmins.json()) as { data: unknown[] }).data).toHaveLength(2);

    // Protecting the last active owner: demoting or disabling owner MUST fail with 409
    const demoteLastOwner = await req(`/api/v1/admin/administrators/${ownerUserId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      json: { role: "editor" },
    });
    expect(demoteLastOwner.status).toBe(409);

    const disableLastOwner = await req(`/api/v1/admin/administrators/${ownerUserId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      json: { status: "disabled" },
    });
    expect(disableLastOwner.status).toBe(409);

    // Disabling editor IMMEDIATELY revokes editor sessions!
    const disableEditor = await req(`/api/v1/admin/administrators/${editorUserId}`, {
      method: "PATCH",
      cookie: ownerCookie,
      json: { status: "disabled" },
    });
    expect(disableEditor.status).toBe(200);

    const editorAfterDisable = await req("/api/v1/admin/session", { cookie: editorCookie });
    expect(editorAfterDisable.status).toBe(401);

    // Owner sign-out invalidates session cookie
    const signOut = await req("/api/auth/sign-out", {
      method: "POST",
      cookie: ownerCookie,
      json: {},
    });
    expect(signOut.status).toBe(200);
    expect((await req("/api/v1/admin/session", { cookie: ownerCookie })).status).toBe(401);

    // Verify structured request logs NEVER leaked passwords, cookies, message bodies, or DB URLs
    expect(capturedLogs.length).toBeGreaterThan(50);
    const allLogsText = JSON.stringify(capturedLogs);
    expect(allLogsText).not.toContain(ownerPassword);
    expect(allLogsText).not.toContain(editorPassword);
    expect(allLogsText).not.toContain("better-auth.session_token");
    expect(allLogsText).not.toContain(secretMessageBody);
    expect(allLogsText).not.toContain("local-psyduck");
  });
});
