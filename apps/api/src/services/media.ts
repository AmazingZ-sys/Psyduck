import { randomUUID } from "node:crypto";
import sharp, { type Metadata } from "sharp";
import { and, count, desc, eq, ilike, isNotNull, isNull, ne, sql } from "drizzle-orm";
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_PDF_SIZE_BYTES,
  type MediaPatchInput,
  type MediaUploadInitInput,
  type MediaVariant,
} from "@psyduck/contracts";
import {
  contentEntries,
  contentRevisions,
  contentSeo,
  type Database,
  mediaAssets,
  type MediaVariantsMap,
  revisionMediaLinks,
} from "@psyduck/database";
import type { AdminActor } from "../context.js";
import { Errors } from "../lib/errors.js";
import { escapeLikePattern, sha256Hex } from "../lib/http.js";
import { assertActiveActorInTransaction } from "../middleware/admin-auth.js";
import type { StorageAdapter } from "../storage/adapter.js";
import { recordAuditLog } from "./audit.js";

const MAX_IMAGE_PIXELS = 64_000_000;
const MAX_IMAGE_DIMENSION = 8_192;
const UPLOAD_EXPIRY_SECONDS = 900; // 15 minutes

const FORBIDDEN_PDF_TOKENS = [
  "/Encrypt",
  "/JavaScript",
  "/JS",
  "/OpenAction",
  "/AA",
  "/Launch",
  "/EmbeddedFile",
  "/EmbeddedFiles",
  "/RichMedia",
];

function validatePdfBytes(data: Buffer): void {
  if (data.byteLength > MAX_PDF_SIZE_BYTES) {
    throw Errors.payloadTooLarge("PDF exceeds maximum 15 MiB size limit");
  }
  const header = data.subarray(0, 16).toString("latin1");
  if (!/^%PDF-[12]\.\d/.test(header)) {
    throw Errors.unsupportedMediaType("Uploaded file is not a valid PDF document");
  }
  const tail = data.subarray(Math.max(0, data.byteLength - 1024)).toString("latin1");
  if (!tail.includes("%%EOF")) {
    throw Errors.unsupportedMediaType("Uploaded PDF document is truncated or malformed");
  }
  const fullLatin1 = data.toString("latin1");
  for (const token of FORBIDDEN_PDF_TOKENS) {
    const pattern = new RegExp(`${token}(?![A-Za-z0-9])`);
    if (pattern.test(fullLatin1)) {
      throw Errors.unsupportedMediaType(
        "Encrypted, scripted, or attachment-bearing PDF documents are not permitted",
      );
    }
  }
}

async function processImageBytes(mediaId: string, data: Buffer) {
  if (data.byteLength > MAX_IMAGE_SIZE_BYTES) {
    throw Errors.payloadTooLarge("Image exceeds maximum 10 MiB size limit");
  }
  let metadata: Metadata;
  try {
    metadata = await sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  } catch {
    throw Errors.unsupportedMediaType("Uploaded file is not a valid supported image");
  }

  if (
    !metadata.format ||
    !["jpeg", "png", "webp"].includes(metadata.format) ||
    !metadata.width ||
    !metadata.height
  ) {
    throw Errors.unsupportedMediaType("Only JPEG, PNG, and WebP images are supported");
  }

  if (
    metadata.width > MAX_IMAGE_DIMENSION ||
    metadata.height > MAX_IMAGE_DIMENSION ||
    metadata.width * metadata.height > MAX_IMAGE_PIXELS
  ) {
    throw Errors.validation([
      { path: "file", code: "too_big", message: "Image dimensions exceed allowed pixel limit" },
    ]);
  }

  // Re-encode original without EXIF/metadata
  let originalBuffer: Buffer;
  let originalMime: string;
  let originalExt: string;

  if (metadata.format === "jpeg") {
    originalBuffer = await sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .jpeg({ quality: 90 })
      .toBuffer();
    originalMime = "image/jpeg";
    originalExt = "jpg";
  } else if (metadata.format === "png") {
    originalBuffer = await sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .png({ compressionLevel: 8 })
      .toBuffer();
    originalMime = "image/png";
    originalExt = "png";
  } else {
    originalBuffer = await sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS })
      .rotate()
      .webp({ quality: 90 })
      .toBuffer();
    originalMime = "image/webp";
    originalExt = "webp";
  }

  const originalMeta = await sharp(originalBuffer).metadata();
  const displayResult = await sharp(originalBuffer)
    .resize({ width: 1600, withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });

  const thumbResult = await sharp(originalBuffer)
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });

  const originalKey = `final/${mediaId}/original.${originalExt}`;
  const displayKey = `final/${mediaId}/display.webp`;
  const thumbKey = `final/${mediaId}/thumbnail.webp`;

  const variants: MediaVariantsMap = {
    original: {
      storageKey: originalKey,
      mimeType: originalMime,
      sizeBytes: originalBuffer.byteLength,
      width: originalMeta.width ?? metadata.width,
      height: originalMeta.height ?? metadata.height,
    },
    display: {
      storageKey: displayKey,
      mimeType: "image/webp",
      sizeBytes: displayResult.info.size,
      width: displayResult.info.width,
      height: displayResult.info.height,
    },
    thumbnail: {
      storageKey: thumbKey,
      mimeType: "image/webp",
      sizeBytes: thumbResult.info.size,
      width: thumbResult.info.width,
      height: thumbResult.info.height,
    },
  };

  return {
    originalKey,
    originalMime,
    originalBuffer,
    displayKey,
    displayBuffer: displayResult.data,
    thumbKey,
    thumbBuffer: thumbResult.data,
    width: originalMeta.width ?? metadata.width,
    height: originalMeta.height ?? metadata.height,
    sha256: sha256Hex(originalBuffer),
    variants,
  };
}

function listVariantNames(variants: MediaVariantsMap | null): MediaVariant[] {
  if (!variants) return [];
  const names: MediaVariant[] = [];
  if (variants.original) names.push("original");
  if (variants.display) names.push("display");
  if (variants.thumbnail) names.push("thumbnail");
  return names;
}

async function getMediaReferenceCount(
  db: Pick<Database, "select">,
  mediaId: string,
): Promise<number> {
  const [linkCount] = await db
    .select({ value: count() })
    .from(revisionMediaLinks)
    .where(eq(revisionMediaLinks.mediaId, mediaId));
  const [seoCount] = await db
    .select({ value: count() })
    .from(contentSeo)
    .where(eq(contentSeo.ogMediaId, mediaId));
  const [settingsCount] = await db
    .select({ value: count() })
    .from(contentRevisions)
    .innerJoin(contentEntries, eq(contentEntries.id, contentRevisions.entryId))
    .where(
      and(
        eq(contentEntries.kind, "settings"),
        isNull(contentEntries.deletedAt),
        sql`${contentRevisions.payload}->>'defaultOgMediaId' = ${mediaId}`,
      ),
    );
  return (
    Number(linkCount?.value ?? 0) + Number(seoCount?.value ?? 0) + Number(settingsCount?.value ?? 0)
  );
}

export async function isMediaPubliclyReferenced(
  db: Pick<Database, "select">,
  mediaId: string,
): Promise<boolean> {
  const [linkRef] = await db
    .select({ mediaId: revisionMediaLinks.mediaId })
    .from(revisionMediaLinks)
    .innerJoin(
      contentEntries,
      eq(contentEntries.publishedRevisionId, revisionMediaLinks.revisionId),
    )
    .where(
      and(
        eq(revisionMediaLinks.mediaId, mediaId),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);
  if (linkRef) return true;

  const [seoRef] = await db
    .select({ ogMediaId: contentSeo.ogMediaId })
    .from(contentSeo)
    .innerJoin(contentEntries, eq(contentEntries.publishedRevisionId, contentSeo.revisionId))
    .where(
      and(
        eq(contentSeo.ogMediaId, mediaId),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);
  if (seoRef) return true;

  const [settingsRef] = await db
    .select({ id: contentEntries.id })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "settings"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
        sql`${contentRevisions.payload}->>'defaultOgMediaId' = ${mediaId}`,
      ),
    )
    .limit(1);
  return Boolean(settingsRef);
}

function toAdminMediaDto(row: typeof mediaAssets.$inferSelect, referencedByCount: number) {
  return {
    id: row.id,
    kind: row.kind,
    state: row.state,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    width: row.width,
    height: row.height,
    altText: row.altText,
    variants: listVariantNames(row.variants),
    visibility: row.visibility,
    version: row.version,
    uploadedBy: row.uploadedBy,
    referencedByCount,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function initMediaUpload(
  db: Database,
  storage: StorageAdapter,
  actor: AdminActor,
  input: MediaUploadInitInput,
  requestId: string,
) {
  const mediaId = randomUUID();
  const stagingKey = `staging/${mediaId}/${randomUUID()}`;
  const presigned = await storage.createPresignedPut({
    stagingKey,
    mimeType: input.mimeType,
    maxBytes: input.kind === "image" ? MAX_IMAGE_SIZE_BYTES : MAX_PDF_SIZE_BYTES,
    expiresInSeconds: UPLOAD_EXPIRY_SECONDS,
  });

  await db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId);
    await tx.insert(mediaAssets).values({
      id: mediaId,
      kind: input.kind,
      state: "pending",
      stagingKey,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      visibility: "private",
      version: 1,
      uploadedBy: actor.userId,
      expiresAt: presigned.expiresAt,
    });
    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "media.upload_initiated",
      resourceType: "media",
      resourceId: mediaId,
      requestId,
      metadata: { kind: input.kind, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
    });
  });

  return {
    mediaId,
    uploadUrl: presigned.uploadUrl,
    headers: presigned.headers,
    expiresAt: presigned.expiresAt.toISOString(),
  };
}

export async function receiveLocalUpload(
  storage: StorageAdapter,
  token: string,
  bodyBuffer: Buffer,
) {
  if (!storage.verifyLocalUploadToken) {
    throw Errors.notFound();
  }
  const payload = storage.verifyLocalUploadToken(token);
  if (!payload) {
    throw Errors.forbidden("Upload token is invalid or expired", "media.upload_token_invalid");
  }
  if (bodyBuffer.byteLength === 0) {
    throw Errors.badRequest("Upload body must not be empty");
  }
  if (bodyBuffer.byteLength > payload.maxBytes) {
    throw Errors.payloadTooLarge("Uploaded file exceeds declared limit");
  }
  await storage.putObject(payload.stagingKey, bodyBuffer, payload.mimeType);
}

export async function completeMediaUpload(
  db: Database,
  storage: StorageAdapter,
  actor: AdminActor,
  mediaId: string,
  requestId: string,
) {
  const [existing] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, mediaId), ne(mediaAssets.state, "deleted")))
    .limit(1);

  if (!existing) {
    throw Errors.notFound("Media asset not found");
  }

  if (existing.state === "ready") {
    const refCount = await getMediaReferenceCount(db, mediaId);
    return toAdminMediaDto(existing, refCount);
  }

  if (existing.state !== "pending") {
    throw Errors.conflict("Media asset cannot be completed in its current state");
  }

  if (actor.role === "editor" && existing.uploadedBy !== actor.userId) {
    throw Errors.forbidden("Editors can only complete their own uploads");
  }

  if (existing.expiresAt && existing.expiresAt.getTime() < Date.now()) {
    await db
      .update(mediaAssets)
      .set({ state: "rejected", updatedAt: new Date() })
      .where(eq(mediaAssets.id, mediaId));
    if (existing.stagingKey) {
      await storage.deleteObject(existing.stagingKey);
    }
    throw Errors.conflict("Upload session has expired");
  }

  const [claimed] = await db
    .update(mediaAssets)
    .set({ state: "processing", updatedAt: new Date() })
    .where(and(eq(mediaAssets.id, mediaId), eq(mediaAssets.state, "pending")))
    .returning();

  if (!claimed || !claimed.stagingKey) {
    throw Errors.conflict("Upload is already being processed");
  }

  const rawBytes = await storage.getObject(claimed.stagingKey);
  if (!rawBytes) {
    await db
      .update(mediaAssets)
      .set({ state: "pending", updatedAt: new Date() })
      .where(eq(mediaAssets.id, mediaId));
    throw Errors.validation([
      { path: "file", code: "missing_upload", message: "No staged file found for this upload" },
    ]);
  }

  try {
    if (claimed.kind === "image") {
      const processed = await processImageBytes(mediaId, rawBytes);
      await storage.putObject(
        processed.originalKey,
        processed.originalBuffer,
        processed.originalMime,
      );
      await storage.putObject(processed.displayKey, processed.displayBuffer, "image/webp");
      await storage.putObject(processed.thumbKey, processed.thumbBuffer, "image/webp");

      const updated = await db.transaction(async (tx) => {
        await assertActiveActorInTransaction(tx, actor.userId);
        const [row] = await tx
          .update(mediaAssets)
          .set({
            state: "ready",
            stagingKey: null,
            storageKey: processed.originalKey,
            mimeType: processed.originalMime,
            sizeBytes: processed.originalBuffer.byteLength,
            sha256: processed.sha256,
            width: processed.width,
            height: processed.height,
            variants: processed.variants,
            expiresAt: null,
            version: claimed.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(mediaAssets.id, mediaId))
          .returning();

        await recordAuditLog(tx, {
          actorUserId: actor.userId,
          action: "media.completed",
          resourceType: "media",
          resourceId: mediaId,
          requestId,
          metadata: {
            kind: "image",
            mimeType: processed.originalMime,
            sizeBytes: processed.originalBuffer.byteLength,
          },
        });
        return row;
      });

      await storage.deleteObject(claimed.stagingKey);
      return toAdminMediaDto(updated, 0);
    }

    // PDF validation and finalization
    validatePdfBytes(rawBytes);
    const finalKey = `final/${mediaId}/original.pdf`;
    const sha256 = sha256Hex(rawBytes);
    const variants: MediaVariantsMap = {
      original: {
        storageKey: finalKey,
        mimeType: "application/pdf",
        sizeBytes: rawBytes.byteLength,
      },
    };
    await storage.putObject(finalKey, rawBytes, "application/pdf");

    const updated = await db.transaction(async (tx) => {
      await assertActiveActorInTransaction(tx, actor.userId);
      const [row] = await tx
        .update(mediaAssets)
        .set({
          state: "ready",
          stagingKey: null,
          storageKey: finalKey,
          mimeType: "application/pdf",
          sizeBytes: rawBytes.byteLength,
          sha256,
          width: null,
          height: null,
          variants,
          expiresAt: null,
          version: claimed.version + 1,
          updatedAt: new Date(),
        })
        .where(eq(mediaAssets.id, mediaId))
        .returning();

      await recordAuditLog(tx, {
        actorUserId: actor.userId,
        action: "media.completed",
        resourceType: "media",
        resourceId: mediaId,
        requestId,
        metadata: { kind: "pdf", mimeType: "application/pdf", sizeBytes: rawBytes.byteLength },
      });
      return row;
    });

    await storage.deleteObject(claimed.stagingKey);
    return toAdminMediaDto(updated, 0);
  } catch (error) {
    await db
      .update(mediaAssets)
      .set({ state: "rejected", stagingKey: null, updatedAt: new Date() })
      .where(eq(mediaAssets.id, mediaId));
    await storage.deleteObject(claimed.stagingKey);
    throw error;
  }
}

export async function listAdminMedia(
  db: Database,
  query: {
    page: number;
    pageSize: number;
    kind?: "image" | "pdf";
    state?: "pending" | "processing" | "ready" | "rejected" | "deleted";
    visibility?: "private" | "public_eligible";
    q?: string;
  },
) {
  const conditions = [ne(mediaAssets.state, "deleted")];
  if (query.kind) conditions.push(eq(mediaAssets.kind, query.kind));
  if (query.state) conditions.push(eq(mediaAssets.state, query.state));
  if (query.visibility) conditions.push(eq(mediaAssets.visibility, query.visibility));
  if (query.q) {
    conditions.push(ilike(mediaAssets.altText, `%${escapeLikePattern(query.q)}%`));
  }

  const whereClause = and(...conditions);
  const [{ total }] = await db.select({ total: count() }).from(mediaAssets).where(whereClause);
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(whereClause)
    .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  const items = await Promise.all(
    rows.map(async (row) => toAdminMediaDto(row, await getMediaReferenceCount(db, row.id))),
  );

  return {
    data: items,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: Number(total ?? 0),
    },
  };
}

export async function getAdminMediaById(db: Database, mediaId: string) {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, mediaId), ne(mediaAssets.state, "deleted")))
    .limit(1);
  if (!row) {
    throw Errors.notFound("Media asset not found");
  }
  const refCount = await getMediaReferenceCount(db, mediaId);
  return toAdminMediaDto(row, refCount);
}

export async function patchAdminMedia(
  db: Database,
  actor: AdminActor,
  mediaId: string,
  ifMatchVersion: number,
  input: MediaPatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const activeActor = await assertActiveActorInTransaction(tx, actor.userId);
    const [existing] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, mediaId), ne(mediaAssets.state, "deleted")))
      .for("update")
      .limit(1);

    if (!existing) {
      throw Errors.notFound("Media asset not found");
    }
    if (existing.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    if (activeActor.role === "editor") {
      if (input.visibility !== undefined) {
        throw Errors.forbidden(
          "Only owners can change media visibility",
          "media.visibility_denied",
        );
      }
      if (existing.uploadedBy !== activeActor.userId) {
        throw Errors.forbidden(
          "Editors can only update descriptions of their own uploaded media",
          "media.edit_denied",
        );
      }
    }

    if (input.visibility === "public_eligible" && existing.state !== "ready") {
      throw Errors.conflict("Only ready media assets can be marked public_eligible");
    }

    if (input.visibility === "private" && existing.visibility === "public_eligible") {
      const hasPublicRef = await isMediaPubliclyReferenced(tx, mediaId);
      if (hasPublicRef) {
        throw Errors.conflict(
          "Media asset is referenced by published content and cannot be set private while published",
        );
      }
    }

    const [updated] = await tx
      .update(mediaAssets)
      .set({
        altText: input.altText !== undefined ? input.altText : existing.altText,
        visibility: input.visibility !== undefined ? input.visibility : existing.visibility,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(mediaAssets.id, mediaId))
      .returning();

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "media.updated",
      resourceType: "media",
      resourceId: mediaId,
      requestId,
      metadata: {
        visibilityChanged: input.visibility !== undefined,
        visibility: updated.visibility,
      },
    });

    const refCount = await getMediaReferenceCount(tx, mediaId);
    return toAdminMediaDto(updated, refCount);
  });
}

export async function deleteAdminMedia(
  db: Database,
  storage: StorageAdapter,
  actor: AdminActor,
  mediaId: string,
  ifMatchVersion: number,
  requestId: string,
) {
  const keysToDelete = await db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const [existing] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, mediaId), ne(mediaAssets.state, "deleted")))
      .for("update")
      .limit(1);

    if (!existing) {
      throw Errors.notFound("Media asset not found");
    }
    if (existing.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const refCount = await getMediaReferenceCount(tx, mediaId);
    if (refCount > 0) {
      throw Errors.conflict("Media asset is currently referenced by content revisions");
    }

    await tx
      .update(mediaAssets)
      .set({
        state: "deleted",
        visibility: "private",
        stagingKey: null,
        storageKey: null,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(mediaAssets.id, mediaId));

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "media.deleted",
      resourceType: "media",
      resourceId: mediaId,
      requestId,
    });

    const keys: string[] = [];
    if (existing.stagingKey) keys.push(existing.stagingKey);
    if (existing.storageKey) keys.push(existing.storageKey);
    if (existing.variants) {
      for (const variant of Object.values(existing.variants)) {
        if (variant?.storageKey) keys.push(variant.storageKey);
      }
    }
    return [...new Set(keys)];
  });

  for (const key of keysToDelete) {
    await storage.deleteObject(key);
  }
}

export async function readMediaBytes(
  db: Database,
  storage: StorageAdapter,
  mediaId: string,
  variant: MediaVariant,
  mode: "public" | "admin",
) {
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, mediaId), eq(mediaAssets.state, "ready")))
    .limit(1);

  if (!asset) {
    throw Errors.notFound("Media asset not found");
  }

  if (mode === "public") {
    if (asset.visibility !== "public_eligible") {
      throw Errors.notFound("Media asset not found");
    }
    const referenced = await isMediaPubliclyReferenced(db, mediaId);
    if (!referenced) {
      throw Errors.notFound("Media asset not found");
    }
  }

  const variantRecord = asset.variants?.[variant];
  if (!variantRecord) {
    throw Errors.notFound("Requested media variant not found");
  }

  const buffer = await storage.getObject(variantRecord.storageKey);
  if (!buffer) {
    throw Errors.notFound("Media object missing from storage");
  }

  return {
    kind: asset.kind,
    mimeType: variantRecord.mimeType,
    buffer,
    sizeBytes: buffer.byteLength,
  };
}
