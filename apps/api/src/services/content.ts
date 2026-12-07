import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  type AdminContentListQuery,
  type ContentCreateInput,
  type ContentKind,
  type ContentPatchInput,
  type ContentStatus,
  inspectBody,
  type MediaPurpose,
  type MediaReference,
  type MediaVariant,
  payloadSchemas,
  type ProfilePatchInput,
  type PublishRequestInput,
  type SeoPatchInput,
  type SettingsPatchInput,
} from "@psyduck/contracts";
import {
  contentEntries,
  contentRevisions,
  contentSeo,
  type Database,
  mediaAssets,
  type MediaVariantsMap,
  outboxEvents,
  revisionMediaLinks,
  revisionTaxonomies,
} from "@psyduck/database";
import type { AdminActor } from "../context.js";
import { Errors, formatZodError } from "../lib/errors.js";
import { decodeSitemapCursor, encodeSitemapCursor, escapeLikePattern } from "../lib/http.js";
import { assertActiveActorInTransaction } from "../middleware/admin-auth.js";
import { recordAuditLog } from "./audit.js";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type DbLike = Pick<Database, "select">;

const SINGLE_VALUE_PURPOSES = new Set<MediaPurpose>(["cover", "og", "portrait", "resume_pdf"]);

function computeEntryStatus(entry: {
  publishedRevisionId: string | null;
  archivedAt: Date | null;
}): ContentStatus {
  if (entry.archivedAt) return "archived";
  if (entry.publishedRevisionId) return "published";
  return "draft";
}

function listVariantNames(variants: MediaVariantsMap | null): MediaVariant[] {
  if (!variants) return [];
  const list: MediaVariant[] = [];
  if (variants.original) list.push("original");
  if (variants.display) list.push("display");
  if (variants.thumbnail) list.push("thumbnail");
  return list;
}

function toPublicMediaRef(asset: typeof mediaAssets.$inferSelect, altOverride?: string | null) {
  const variants = listVariantNames(asset.variants);
  const preferredVariant: MediaVariant =
    asset.kind === "image" && variants.includes("display") ? "display" : "original";
  return {
    id: asset.id,
    kind: asset.kind,
    mimeType: asset.mimeType,
    width: asset.width,
    height: asset.height,
    altText: altOverride ?? asset.altText,
    variants,
    url: `/api/v1/public/media/${asset.id}/${preferredVariant}`,
  };
}

function validatePayloadForKind(kind: ContentKind, payload: Record<string, unknown>) {
  const schema = payloadSchemas[kind];
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const details = formatZodError(parsed.error).map((d) => ({
      ...d,
      path: d.path === "$" ? "payload" : `payload.${d.path}`,
    }));
    throw Errors.validation(details);
  }
  return parsed.data as Record<string, unknown>;
}

async function validateAndNormalizeMediaRefs(
  tx: Tx,
  mediaInput: MediaReference[],
  body: Record<string, unknown> | null,
  ogMediaId: string | null,
) {
  const merged = new Map<
    string,
    { mediaId: string; purpose: MediaPurpose; position: number; altOverride: string | null }
  >();

  for (const item of mediaInput) {
    const key = `${item.purpose}:${item.mediaId}`;
    merged.set(key, {
      mediaId: item.mediaId,
      purpose: item.purpose,
      position: item.position ?? 0,
      altOverride: item.altOverride ?? null,
    });
  }

  if (body) {
    const inspected = inspectBody(body);
    if (!inspected) {
      throw Errors.validation([
        { path: "body", code: "invalid_type", message: "Invalid rich-text document" },
      ]);
    }
    inspected.images.forEach((mediaId, index) => {
      const key = `body:${mediaId}`;
      if (!merged.has(key)) {
        merged.set(key, { mediaId, purpose: "body", position: index, altOverride: null });
      }
    });
  }

  if (ogMediaId) {
    for (const [key, item] of merged.entries()) {
      if (item.purpose === "og") {
        merged.delete(key);
      }
    }
    merged.set(`og:${ogMediaId}`, {
      mediaId: ogMediaId,
      purpose: "og",
      position: 0,
      altOverride: null,
    });
  }

  const list = [...merged.values()];
  const seenSinglePurpose = new Set<MediaPurpose>();
  for (const item of list) {
    if (SINGLE_VALUE_PURPOSES.has(item.purpose)) {
      if (seenSinglePurpose.has(item.purpose)) {
        throw Errors.validation([
          {
            path: "media",
            code: "duplicate_purpose",
            message: `Only one ${item.purpose} media item is allowed`,
          },
        ]);
      }
      seenSinglePurpose.add(item.purpose);
    }
  }

  const uniqueIds = [...new Set(list.map((m) => m.mediaId))];
  if (uniqueIds.length > 0) {
    const found = await tx
      .select({ id: mediaAssets.id, kind: mediaAssets.kind, state: mediaAssets.state })
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, uniqueIds));

    const byId = new Map(found.map((row) => [row.id, row]));
    for (const item of list) {
      const asset = byId.get(item.mediaId);
      if (!asset || asset.state !== "ready") {
        throw Errors.validation([
          {
            path: "media",
            code: "invalid_reference",
            message: `Media ${item.mediaId} is missing or not ready`,
          },
        ]);
      }
      if (item.purpose === "resume_pdf" && asset.kind !== "pdf") {
        throw Errors.validation([
          { path: "media", code: "invalid_kind", message: "resume_pdf must reference a PDF asset" },
        ]);
      }
      if (item.purpose !== "resume_pdf" && asset.kind !== "image") {
        throw Errors.validation([
          {
            path: "media",
            code: "invalid_kind",
            message: `${item.purpose} must reference an image asset`,
          },
        ]);
      }
    }
  }

  return list;
}

async function validateTaxonomiesForDraft(
  tx: Tx,
  kind: ContentKind,
  taxonomyIds: string[],
): Promise<string[]> {
  const uniqueIds = [...new Set(taxonomyIds)];
  if (uniqueIds.length === 0) return [];
  if (kind !== "project" && kind !== "post") {
    throw Errors.validation([
      {
        path: "taxonomyIds",
        code: "unsupported",
        message: "Only projects and posts can link taxonomies",
      },
    ]);
  }

  const rows = await tx
    .select({
      id: contentEntries.id,
      kind: contentEntries.kind,
      scope: contentEntries.scope,
      deletedAt: contentEntries.deletedAt,
    })
    .from(contentEntries)
    .where(inArray(contentEntries.id, uniqueIds));

  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const id of uniqueIds) {
    const tax = byId.get(id);
    if (!tax || tax.deletedAt !== null) {
      throw Errors.validation([
        { path: "taxonomyIds", code: "invalid_reference", message: `Taxonomy ${id} not found` },
      ]);
    }
    if ((tax.kind !== "category" && tax.kind !== "tag") || tax.scope !== kind) {
      throw Errors.validation([
        {
          path: "taxonomyIds",
          code: "invalid_scope",
          message: `Taxonomy ${id} does not match scope ${kind}`,
        },
      ]);
    }
  }

  return uniqueIds;
}

async function validateAuthorForDraft(
  tx: Tx,
  kind: ContentKind,
  authorEntryId: string | null,
): Promise<string | null> {
  if (!authorEntryId) return null;
  if (kind !== "post") {
    throw Errors.validation([
      {
        path: "authorEntryId",
        code: "unsupported",
        message: "Only posts can specify authorEntryId",
      },
    ]);
  }
  const [author] = await tx
    .select({ id: contentEntries.id })
    .from(contentEntries)
    .where(
      and(
        eq(contentEntries.id, authorEntryId),
        eq(contentEntries.kind, "profile"),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);
  if (!author) {
    throw Errors.validation([
      {
        path: "authorEntryId",
        code: "invalid_reference",
        message: "Author profile entry not found",
      },
    ]);
  }
  return author.id;
}

async function hydrateAdminRevision(db: DbLike, revisionId: string) {
  const [rev] = await db
    .select()
    .from(contentRevisions)
    .where(eq(contentRevisions.id, revisionId))
    .limit(1);
  if (!rev) return null;

  const [seoRow] = await db
    .select()
    .from(contentSeo)
    .where(eq(contentSeo.revisionId, revisionId))
    .limit(1);

  const mediaRows = await db
    .select({
      mediaId: revisionMediaLinks.mediaId,
      purpose: revisionMediaLinks.purpose,
      position: revisionMediaLinks.position,
      altOverride: revisionMediaLinks.altOverride,
      kind: mediaAssets.kind,
      mimeType: mediaAssets.mimeType,
      state: mediaAssets.state,
      visibility: mediaAssets.visibility,
      altText: mediaAssets.altText,
    })
    .from(revisionMediaLinks)
    .innerJoin(mediaAssets, eq(mediaAssets.id, revisionMediaLinks.mediaId))
    .where(eq(revisionMediaLinks.revisionId, revisionId))
    .orderBy(asc(revisionMediaLinks.purpose), asc(revisionMediaLinks.position));

  const taxRows = await db
    .select({
      id: contentEntries.id,
      kind: contentEntries.kind,
      scope: contentEntries.scope,
      slug: contentEntries.slug,
      draftRevisionId: contentEntries.draftRevisionId,
      publishedRevisionId: contentEntries.publishedRevisionId,
    })
    .from(revisionTaxonomies)
    .innerJoin(contentEntries, eq(contentEntries.id, revisionTaxonomies.taxonomyEntryId))
    .where(eq(revisionTaxonomies.revisionId, revisionId));

  const taxonomies = await Promise.all(
    taxRows.map(async (tax) => {
      const targetRevId = tax.publishedRevisionId ?? tax.draftRevisionId;
      let label = tax.slug;
      if (targetRevId) {
        const [taxRev] = await db
          .select({ payload: contentRevisions.payload, title: contentRevisions.title })
          .from(contentRevisions)
          .where(eq(contentRevisions.id, targetRevId))
          .limit(1);
        if (taxRev) {
          label =
            typeof taxRev.payload.label === "string" && taxRev.payload.label
              ? taxRev.payload.label
              : taxRev.title;
        }
      }
      return {
        id: tax.id,
        kind: tax.kind as "category" | "tag",
        scope: tax.scope as "project" | "post",
        slug: tax.slug,
        label,
      };
    }),
  );

  return {
    id: rev.id,
    revisionNumber: rev.revisionNumber,
    schemaVersion: rev.schemaVersion,
    title: rev.title,
    summary: rev.summary,
    body: rev.bodyJson,
    payload: rev.payload,
    sortOrder: rev.sortOrder,
    featured: rev.isFeatured,
    authorEntryId: rev.authorEntryId,
    seo: {
      metaTitle: seoRow?.metaTitle ?? null,
      metaDescription: seoRow?.metaDescription ?? null,
      ogMediaId: seoRow?.ogMediaId ?? null,
      indexPolicy: seoRow?.indexPolicy ?? null,
    },
    taxonomies,
    media: mediaRows,
    createdBy: rev.createdBy,
    createdAt: rev.createdAt.toISOString(),
  };
}

async function hydrateAdminEntryDetail(db: DbLike, entry: typeof contentEntries.$inferSelect) {
  const [draft, published] = await Promise.all([
    entry.draftRevisionId ? hydrateAdminRevision(db, entry.draftRevisionId) : Promise.resolve(null),
    entry.publishedRevisionId
      ? hydrateAdminRevision(db, entry.publishedRevisionId)
      : Promise.resolve(null),
  ]);
  const active = draft ?? published;

  return {
    id: entry.id,
    kind: entry.kind,
    scope: entry.scope,
    slug: entry.slug,
    title: active?.title ?? entry.slug,
    status: computeEntryStatus(entry),
    version: entry.version,
    hasDraftChanges: entry.draftRevisionId !== null,
    sortOrder: active?.sortOrder ?? 0,
    featured: active?.featured ?? false,
    firstPublishedAt: entry.firstPublishedAt ? entry.firstPublishedAt.toISOString() : null,
    archivedAt: entry.archivedAt ? entry.archivedAt.toISOString() : null,
    updatedAt: entry.updatedAt.toISOString(),
    createdAt: entry.createdAt.toISOString(),
    draftRevisionId: entry.draftRevisionId,
    publishedRevisionId: entry.publishedRevisionId,
    draft,
    published,
  };
}

export async function listAdminContent(
  db: Database,
  kind: ContentKind,
  query: AdminContentListQuery,
) {
  const activeRevJoinCond = eq(
    contentRevisions.id,
    sql`COALESCE(${contentEntries.draftRevisionId}, ${contentEntries.publishedRevisionId})`,
  );

  const conditions = [eq(contentEntries.kind, kind), isNull(contentEntries.deletedAt)];

  if (query.scope) {
    conditions.push(eq(contentEntries.scope, query.scope));
  }
  if (query.status === "draft") {
    conditions.push(isNull(contentEntries.publishedRevisionId), isNull(contentEntries.archivedAt));
  } else if (query.status === "published") {
    conditions.push(
      isNotNull(contentEntries.publishedRevisionId),
      isNull(contentEntries.archivedAt),
    );
  } else if (query.status === "archived") {
    conditions.push(isNotNull(contentEntries.archivedAt));
  }
  if (query.hasDraftChanges !== undefined) {
    conditions.push(
      query.hasDraftChanges
        ? isNotNull(contentEntries.draftRevisionId)
        : isNull(contentEntries.draftRevisionId),
    );
  }
  if (query.q) {
    const pattern = `%${escapeLikePattern(query.q)}%`;
    conditions.push(
      or(
        ilike(contentEntries.slug, pattern),
        ilike(contentRevisions.title, pattern),
        ilike(contentRevisions.summary, pattern),
      )!,
    );
  }

  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(contentEntries)
    .leftJoin(contentRevisions, activeRevJoinCond)
    .where(whereClause);

  const statusRankExpr = sql<number>`CASE WHEN ${contentEntries.archivedAt} IS NOT NULL THEN 2 WHEN ${contentEntries.publishedRevisionId} IS NOT NULL THEN 1 ELSE 0 END`;
  const dir = query.order === "asc" ? asc : desc;
  const sortExpr =
    query.sort === "slug"
      ? dir(contentEntries.slug)
      : query.sort === "title"
        ? dir(contentRevisions.title)
        : query.sort === "status"
          ? dir(statusRankExpr)
          : query.sort === "createdAt"
            ? dir(contentEntries.createdAt)
            : query.sort === "sortOrder"
              ? dir(contentRevisions.sortOrder)
              : dir(contentEntries.updatedAt);

  const rows = await db
    .select({
      entry: contentEntries,
      title: contentRevisions.title,
      sortOrder: contentRevisions.sortOrder,
      featured: contentRevisions.isFeatured,
    })
    .from(contentEntries)
    .leftJoin(contentRevisions, activeRevJoinCond)
    .where(whereClause)
    .orderBy(sortExpr, desc(contentEntries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map(({ entry, title, sortOrder, featured }) => ({
      id: entry.id,
      kind: entry.kind,
      scope: entry.scope,
      slug: entry.slug,
      title: title ?? entry.slug,
      status: computeEntryStatus(entry),
      version: entry.version,
      hasDraftChanges: entry.draftRevisionId !== null,
      sortOrder: sortOrder ?? 0,
      featured: featured ?? false,
      firstPublishedAt: entry.firstPublishedAt ? entry.firstPublishedAt.toISOString() : null,
      archivedAt: entry.archivedAt ? entry.archivedAt.toISOString() : null,
      updatedAt: entry.updatedAt.toISOString(),
      createdAt: entry.createdAt.toISOString(),
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: Number(total ?? 0),
    },
  };
}

async function loadAdminEntry(db: DbLike, kind: ContentKind, idOrSingleton: string | "singleton") {
  const whereClause =
    idOrSingleton === "singleton"
      ? and(
          eq(contentEntries.kind, kind),
          eq(contentEntries.scope, ""),
          eq(contentEntries.slug, "default"),
          isNull(contentEntries.deletedAt),
        )
      : and(
          eq(contentEntries.id, idOrSingleton),
          eq(contentEntries.kind, kind),
          isNull(contentEntries.deletedAt),
        );

  const [entry] = await db.select().from(contentEntries).where(whereClause).limit(1);
  if (!entry) {
    throw Errors.notFound("Content entry not found");
  }
  return entry;
}

export async function getAdminContentDetail(
  db: Database,
  kind: ContentKind,
  idOrSingleton: string | "singleton",
) {
  const entry = await loadAdminEntry(db, kind, idOrSingleton);
  return hydrateAdminEntryDetail(db, entry);
}

export async function createAdminContent(
  db: Database,
  kind: ContentKind,
  actor: AdminActor,
  input: ContentCreateInput,
  requestId: string,
) {
  if (kind === "profile" || kind === "settings") {
    throw Errors.conflict("Singleton entries cannot be created via collection routes");
  }

  const isTaxonomy = kind === "category" || kind === "tag";
  if (isTaxonomy && !input.scope) {
    throw Errors.validation([
      {
        path: "scope",
        code: "invalid_type",
        message: "scope ('project' or 'post') is required for categories and tags",
      },
    ]);
  }
  if (!isTaxonomy && input.scope !== undefined) {
    throw Errors.validation([
      {
        path: "scope",
        code: "unrecognized_keys",
        message: "scope is only valid for categories and tags",
      },
    ]);
  }

  const scope = isTaxonomy ? input.scope! : "";
  const validatedPayload = validatePayloadForKind(kind, input.payload);

  if (kind === "post") {
    const inspected = input.body ? inspectBody(input.body) : null;
    validatedPayload.readingMinutes = inspected?.readingMinutes ?? 1;
  }

  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId);
    const mediaLinks = await validateAndNormalizeMediaRefs(
      tx,
      input.media ?? [],
      input.body ?? null,
      null,
    );
    const taxonomyIds = await validateTaxonomiesForDraft(tx, kind, input.taxonomyIds ?? []);
    const authorEntryId = await validateAuthorForDraft(tx, kind, input.authorEntryId ?? null);

    const [entry] = await tx
      .insert(contentEntries)
      .values({
        kind,
        scope,
        slug: input.slug,
        version: 1,
      })
      .returning();

    const [revision] = await tx
      .insert(contentRevisions)
      .values({
        entryId: entry.id,
        revisionNumber: 1,
        schemaVersion: 1,
        title: input.title,
        summary: input.summary ?? null,
        bodyJson: input.body ?? null,
        payload: validatedPayload,
        sortOrder: input.sortOrder ?? 0,
        isFeatured: input.featured ?? false,
        authorEntryId,
        createdBy: actor.userId,
      })
      .returning();

    if (taxonomyIds.length > 0) {
      await tx.insert(revisionTaxonomies).values(
        taxonomyIds.map((taxonomyEntryId) => ({
          revisionId: revision.id,
          taxonomyEntryId,
        })),
      );
    }

    if (mediaLinks.length > 0) {
      await tx.insert(revisionMediaLinks).values(
        mediaLinks.map((m) => ({
          revisionId: revision.id,
          mediaId: m.mediaId,
          purpose: m.purpose,
          position: m.position,
          altOverride: m.altOverride,
        })),
      );
    }

    const [updatedEntry] = await tx
      .update(contentEntries)
      .set({ draftRevisionId: revision.id })
      .where(eq(contentEntries.id, entry.id))
      .returning();

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "content.created",
      resourceType: kind,
      resourceId: entry.id,
      requestId,
      metadata: { slug: entry.slug, revisionNumber: 1 },
    });

    return hydrateAdminEntryDetail(tx, updatedEntry);
  });
}

async function appendDraftRevisionInTx(
  tx: Tx,
  entry: typeof contentEntries.$inferSelect,
  actor: AdminActor,
  updates: {
    slug?: string;
    title?: string;
    summary?: string | null;
    body?: Record<string, unknown> | null;
    payload?: Record<string, unknown>;
    sortOrder?: number;
    featured?: boolean;
    authorEntryId?: string | null;
    taxonomyIds?: string[];
    media?: MediaReference[];
    seo?: SeoPatchInput;
  },
  auditAction: string,
  requestId: string,
) {
  const baseRevisionId = entry.draftRevisionId ?? entry.publishedRevisionId;
  if (!baseRevisionId) {
    throw Errors.conflict("Entry has no base revision to update");
  }

  const [baseRev] = await tx
    .select()
    .from(contentRevisions)
    .where(eq(contentRevisions.id, baseRevisionId))
    .limit(1);
  if (!baseRev) {
    throw Errors.conflict("Base revision missing");
  }

  const [baseSeo] = await tx
    .select()
    .from(contentSeo)
    .where(eq(contentSeo.revisionId, baseRevisionId))
    .limit(1);

  const existingMedia = await tx
    .select()
    .from(revisionMediaLinks)
    .where(eq(revisionMediaLinks.revisionId, baseRevisionId));

  const existingTaxonomies = await tx
    .select({ taxonomyEntryId: revisionTaxonomies.taxonomyEntryId })
    .from(revisionTaxonomies)
    .where(eq(revisionTaxonomies.revisionId, baseRevisionId));

  let nextSlug = entry.slug;
  if (updates.slug !== undefined && updates.slug !== entry.slug) {
    if (entry.kind === "profile" || entry.kind === "settings") {
      throw Errors.conflict("Singleton slug cannot be changed");
    }
    if (entry.firstPublishedAt !== null) {
      throw Errors.conflict("Slug is immutable after first publication");
    }
    nextSlug = updates.slug;
  }

  const nextTitle = updates.title !== undefined ? updates.title : baseRev.title;
  const nextSummary = updates.summary !== undefined ? updates.summary : baseRev.summary;
  const nextBody = updates.body !== undefined ? updates.body : baseRev.bodyJson;
  const rawNextPayload = updates.payload !== undefined ? updates.payload : baseRev.payload;
  const validatedPayload = validatePayloadForKind(entry.kind, rawNextPayload);

  if (entry.kind === "post") {
    const inspected = nextBody ? inspectBody(nextBody) : null;
    validatedPayload.readingMinutes = inspected?.readingMinutes ?? 1;
  }

  // Validate settings defaultOgMediaId if present
  if (entry.kind === "settings" && typeof validatedPayload.defaultOgMediaId === "string") {
    const [ogAsset] = await tx
      .select({ id: mediaAssets.id, kind: mediaAssets.kind, state: mediaAssets.state })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, validatedPayload.defaultOgMediaId))
      .limit(1);
    if (!ogAsset || ogAsset.state !== "ready" || ogAsset.kind !== "image") {
      throw Errors.validation([
        {
          path: "defaultOgMediaId",
          code: "invalid_reference",
          message: "defaultOgMediaId must reference a ready image asset",
        },
      ]);
    }
  }

  const nextSortOrder = updates.sortOrder !== undefined ? updates.sortOrder : baseRev.sortOrder;
  const nextFeatured = updates.featured !== undefined ? updates.featured : baseRev.isFeatured;
  const nextAuthorId = await validateAuthorForDraft(
    tx,
    entry.kind,
    updates.authorEntryId !== undefined ? updates.authorEntryId : baseRev.authorEntryId,
  );

  const nextSeo = {
    metaTitle:
      updates.seo?.metaTitle !== undefined ? updates.seo.metaTitle : (baseSeo?.metaTitle ?? null),
    metaDescription:
      updates.seo?.metaDescription !== undefined
        ? updates.seo.metaDescription
        : (baseSeo?.metaDescription ?? null),
    ogMediaId:
      updates.seo?.ogMediaId !== undefined ? updates.seo.ogMediaId : (baseSeo?.ogMediaId ?? null),
    indexPolicy:
      updates.seo?.indexPolicy !== undefined
        ? updates.seo.indexPolicy
        : (baseSeo?.indexPolicy ?? null),
  };

  const mediaInput: MediaReference[] =
    updates.media !== undefined
      ? updates.media
      : existingMedia
          .filter((m) => m.purpose !== "body" && !(updates.seo && m.purpose === "og"))
          .map((m) => ({
            mediaId: m.mediaId,
            purpose: m.purpose,
            position: m.position,
            altOverride: m.altOverride,
          }));

  const normalizedMedia = await validateAndNormalizeMediaRefs(
    tx,
    mediaInput,
    nextBody,
    nextSeo.ogMediaId,
  );

  const nextTaxonomyIds = await validateTaxonomiesForDraft(
    tx,
    entry.kind,
    updates.taxonomyIds !== undefined
      ? updates.taxonomyIds
      : existingTaxonomies.map((t) => t.taxonomyEntryId),
  );

  const [{ maxRev }] = await tx
    .select({ maxRev: sql<number>`COALESCE(MAX(${contentRevisions.revisionNumber}), 0)` })
    .from(contentRevisions)
    .where(eq(contentRevisions.entryId, entry.id));

  const nextRevisionNumber = Number(maxRev ?? 0) + 1;

  const [newRevision] = await tx
    .insert(contentRevisions)
    .values({
      entryId: entry.id,
      revisionNumber: nextRevisionNumber,
      schemaVersion: 1,
      title: nextTitle,
      summary: nextSummary,
      bodyJson: nextBody,
      payload: validatedPayload,
      sortOrder: nextSortOrder,
      isFeatured: nextFeatured,
      authorEntryId: nextAuthorId,
      createdBy: actor.userId,
    })
    .returning();

  if (
    nextSeo.metaTitle !== null ||
    nextSeo.metaDescription !== null ||
    nextSeo.ogMediaId !== null ||
    nextSeo.indexPolicy !== null
  ) {
    await tx.insert(contentSeo).values({
      revisionId: newRevision.id,
      metaTitle: nextSeo.metaTitle,
      metaDescription: nextSeo.metaDescription,
      ogMediaId: nextSeo.ogMediaId,
      indexPolicy: nextSeo.indexPolicy,
    });
  }

  if (nextTaxonomyIds.length > 0) {
    await tx.insert(revisionTaxonomies).values(
      nextTaxonomyIds.map((taxonomyEntryId) => ({
        revisionId: newRevision.id,
        taxonomyEntryId,
      })),
    );
  }

  if (normalizedMedia.length > 0) {
    await tx.insert(revisionMediaLinks).values(
      normalizedMedia.map((m) => ({
        revisionId: newRevision.id,
        mediaId: m.mediaId,
        purpose: m.purpose,
        position: m.position,
        altOverride: m.altOverride,
      })),
    );
  }

  const [updatedEntry] = await tx
    .update(contentEntries)
    .set({
      slug: nextSlug,
      draftRevisionId: newRevision.id,
      version: entry.version + 1,
      updatedAt: new Date(),
    })
    .where(eq(contentEntries.id, entry.id))
    .returning();

  await recordAuditLog(tx, {
    actorUserId: actor.userId,
    action: auditAction,
    resourceType: entry.kind,
    resourceId: entry.id,
    requestId,
    metadata: { revisionNumber: nextRevisionNumber, version: updatedEntry.version },
  });

  return updatedEntry;
}

async function lockEntryForUpdate(tx: Tx, kind: ContentKind, idOrSingleton: string | "singleton") {
  const whereClause =
    idOrSingleton === "singleton"
      ? and(
          eq(contentEntries.kind, kind),
          eq(contentEntries.scope, ""),
          eq(contentEntries.slug, "default"),
          isNull(contentEntries.deletedAt),
        )
      : and(
          eq(contentEntries.id, idOrSingleton),
          eq(contentEntries.kind, kind),
          isNull(contentEntries.deletedAt),
        );

  const [entry] = await tx.select().from(contentEntries).where(whereClause).for("update").limit(1);
  if (!entry) {
    throw Errors.notFound("Content entry not found");
  }
  return entry;
}

export async function patchAdminContent(
  db: Database,
  kind: ContentKind,
  id: string,
  actor: AdminActor,
  ifMatchVersion: number,
  input: ContentPatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId);
    const entry = await lockEntryForUpdate(tx, kind, id);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const baseRevId = entry.draftRevisionId ?? entry.publishedRevisionId;
    const [baseRev] = baseRevId
      ? await tx.select().from(contentRevisions).where(eq(contentRevisions.id, baseRevId)).limit(1)
      : [];

    const mergedPayload =
      input.payload !== undefined ? { ...(baseRev?.payload ?? {}), ...input.payload } : undefined;

    const updated = await appendDraftRevisionInTx(
      tx,
      entry,
      actor,
      {
        slug: input.slug,
        title: input.title,
        summary: input.summary,
        body: input.body,
        payload: mergedPayload,
        sortOrder: input.sortOrder,
        featured: input.featured,
        authorEntryId: input.authorEntryId,
        taxonomyIds: input.taxonomyIds,
        media: input.media,
      },
      "content.draft_updated",
      requestId,
    );

    return hydrateAdminEntryDetail(tx, updated);
  });
}

export async function patchAdminProfile(
  db: Database,
  actor: AdminActor,
  ifMatchVersion: number,
  input: ProfilePatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId);
    const entry = await lockEntryForUpdate(tx, "profile", "singleton");
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const baseRevId = entry.draftRevisionId ?? entry.publishedRevisionId;
    const [baseRev] = baseRevId
      ? await tx.select().from(contentRevisions).where(eq(contentRevisions.id, baseRevId)).limit(1)
      : [];

    const payloadPatch: Record<string, unknown> = {};
    if (input.displayName !== undefined) payloadPatch.displayName = input.displayName;
    if (input.headline !== undefined) payloadPatch.headline = input.headline;
    if (input.bio !== undefined) payloadPatch.bio = input.bio;
    if (input.locationLabel !== undefined) payloadPatch.locationLabel = input.locationLabel;
    if (input.publicEmail !== undefined) payloadPatch.publicEmail = input.publicEmail;
    if (input.links !== undefined) payloadPatch.links = input.links;

    const mergedPayload = { ...(baseRev?.payload ?? {}), ...payloadPatch };
    const updated = await appendDraftRevisionInTx(
      tx,
      entry,
      actor,
      {
        title:
          input.title ??
          (typeof mergedPayload.displayName === "string" ? mergedPayload.displayName : undefined),
        summary:
          input.summary !== undefined
            ? input.summary
            : typeof mergedPayload.headline === "string"
              ? mergedPayload.headline
              : undefined,
        body: input.body,
        payload: mergedPayload,
        media: input.media,
      },
      "profile.draft_updated",
      requestId,
    );

    return hydrateAdminEntryDetail(tx, updated);
  });
}

export async function patchAdminSettings(
  db: Database,
  actor: AdminActor,
  ifMatchVersion: number,
  input: SettingsPatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const entry = await lockEntryForUpdate(tx, "settings", "singleton");
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const baseRevId = entry.draftRevisionId ?? entry.publishedRevisionId;
    const [baseRev] = baseRevId
      ? await tx.select().from(contentRevisions).where(eq(contentRevisions.id, baseRevId)).limit(1)
      : [];

    const mergedPayload = { ...(baseRev?.payload ?? {}), ...input };
    const updated = await appendDraftRevisionInTx(
      tx,
      entry,
      actor,
      {
        title: typeof mergedPayload.siteName === "string" ? mergedPayload.siteName : undefined,
        summary:
          typeof mergedPayload.siteDescription === "string"
            ? mergedPayload.siteDescription
            : undefined,
        payload: mergedPayload,
      },
      "settings.draft_updated",
      requestId,
    );

    return hydrateAdminEntryDetail(tx, updated);
  });
}

export async function getAdminContentSeo(db: Database, kind: "project" | "post", id: string) {
  const entry = await loadAdminEntry(db, kind, id);
  const revId = entry.draftRevisionId ?? entry.publishedRevisionId;
  if (!revId) {
    throw Errors.notFound("Revision not found");
  }
  const [seo] = await db.select().from(contentSeo).where(eq(contentSeo.revisionId, revId)).limit(1);
  return {
    version: entry.version,
    data: {
      metaTitle: seo?.metaTitle ?? null,
      metaDescription: seo?.metaDescription ?? null,
      ogMediaId: seo?.ogMediaId ?? null,
      indexPolicy: seo?.indexPolicy ?? null,
    },
  };
}

export async function patchAdminContentSeo(
  db: Database,
  kind: "project" | "post",
  id: string,
  actor: AdminActor,
  ifMatchVersion: number,
  input: SeoPatchInput,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId);
    const entry = await lockEntryForUpdate(tx, kind, id);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }

    const updated = await appendDraftRevisionInTx(
      tx,
      entry,
      actor,
      { seo: input },
      "content.seo_updated",
      requestId,
    );

    const [seo] = await tx
      .select()
      .from(contentSeo)
      .where(eq(contentSeo.revisionId, updated.draftRevisionId!))
      .limit(1);

    return {
      version: updated.version,
      data: {
        metaTitle: seo?.metaTitle ?? null,
        metaDescription: seo?.metaDescription ?? null,
        ogMediaId: seo?.ogMediaId ?? null,
        indexPolicy: seo?.indexPolicy ?? null,
      },
    };
  });
}

export async function getAdminPreview(
  db: Database,
  kind: ContentKind,
  idOrSingleton: string | "singleton",
) {
  const entry = await loadAdminEntry(db, kind, idOrSingleton);
  const source: "draft" | "published" = entry.draftRevisionId ? "draft" : "published";
  const revId = entry.draftRevisionId ?? entry.publishedRevisionId;
  if (!revId) {
    throw Errors.notFound("No revision available to preview");
  }
  const revision = await hydrateAdminRevision(db, revId);
  if (!revision) {
    throw Errors.notFound("Revision not found");
  }
  return {
    entryId: entry.id,
    kind: entry.kind,
    slug: entry.slug,
    status: computeEntryStatus(entry),
    version: entry.version,
    source,
    revision,
  };
}

export async function publishAdminContent(
  db: Database,
  kind: ContentKind,
  idOrSingleton: string | "singleton",
  actor: AdminActor,
  ifMatchVersion: number,
  input: PublishRequestInput,
  requestId: string,
) {
  if ((kind === "project" || kind === "post") && !input.reviewRef) {
    throw Errors.validation([
      {
        path: "reviewRef",
        code: "required",
        message: "Internal reviewRef is required to publish projects and posts",
      },
    ]);
  }

  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const entry = await lockEntryForUpdate(tx, kind, idOrSingleton);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }
    if (!entry.draftRevisionId) {
      throw Errors.conflict("No pending draft revision available to publish");
    }

    const [draftRev] = await tx
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.id, entry.draftRevisionId))
      .limit(1);
    if (!draftRev) {
      throw Errors.conflict("Draft revision missing");
    }

    validatePayloadForKind(kind, draftRev.payload);

    // Lock and verify all referenced media are ready AND public_eligible
    const linkedMedia = await tx
      .select({ mediaId: revisionMediaLinks.mediaId })
      .from(revisionMediaLinks)
      .where(eq(revisionMediaLinks.revisionId, draftRev.id));

    const [seoRow] = await tx
      .select({ ogMediaId: contentSeo.ogMediaId })
      .from(contentSeo)
      .where(eq(contentSeo.revisionId, draftRev.id))
      .limit(1);

    const mediaIds = new Set<string>(linkedMedia.map((m) => m.mediaId));
    if (seoRow?.ogMediaId) mediaIds.add(seoRow.ogMediaId);
    if (kind === "settings" && typeof draftRev.payload.defaultOgMediaId === "string") {
      mediaIds.add(draftRev.payload.defaultOgMediaId);
    }

    const sortedMediaIds = [...mediaIds].sort();
    if (sortedMediaIds.length > 0) {
      const assets = await tx
        .select({
          id: mediaAssets.id,
          state: mediaAssets.state,
          visibility: mediaAssets.visibility,
        })
        .from(mediaAssets)
        .where(inArray(mediaAssets.id, sortedMediaIds))
        .orderBy(asc(mediaAssets.id))
        .for("update");

      const byId = new Map(assets.map((a) => [a.id, a]));
      for (const mediaId of sortedMediaIds) {
        const asset = byId.get(mediaId);
        if (!asset || asset.state !== "ready" || asset.visibility !== "public_eligible") {
          throw Errors.validation([
            {
              path: "media",
              code: "media_not_public_eligible",
              message: `Media ${mediaId} must be ready and approved as public_eligible before publishing`,
            },
          ]);
        }
      }
    }

    // Lock and verify all referenced taxonomies are published
    const linkedTaxonomies = await tx
      .select({ taxonomyEntryId: revisionTaxonomies.taxonomyEntryId })
      .from(revisionTaxonomies)
      .where(eq(revisionTaxonomies.revisionId, draftRev.id));

    const sortedTaxIds = [...new Set(linkedTaxonomies.map((t) => t.taxonomyEntryId))].sort();
    if (sortedTaxIds.length > 0) {
      const taxEntries = await tx
        .select({
          id: contentEntries.id,
          kind: contentEntries.kind,
          scope: contentEntries.scope,
          publishedRevisionId: contentEntries.publishedRevisionId,
          archivedAt: contentEntries.archivedAt,
          deletedAt: contentEntries.deletedAt,
        })
        .from(contentEntries)
        .where(inArray(contentEntries.id, sortedTaxIds))
        .orderBy(asc(contentEntries.id))
        .for("share");

      const byId = new Map(taxEntries.map((t) => [t.id, t]));
      for (const taxId of sortedTaxIds) {
        const tax = byId.get(taxId);
        if (
          !tax ||
          tax.deletedAt !== null ||
          tax.archivedAt !== null ||
          tax.publishedRevisionId === null ||
          tax.scope !== kind
        ) {
          throw Errors.validation([
            {
              path: "taxonomyIds",
              code: "taxonomy_not_published",
              message: `Taxonomy ${taxId} must be published before referencing it in a published entry`,
            },
          ]);
        }
      }
    }

    // Lock and verify author profile if referenced by a post
    if (kind === "post" && draftRev.authorEntryId) {
      const [author] = await tx
        .select({
          id: contentEntries.id,
          publishedRevisionId: contentEntries.publishedRevisionId,
          archivedAt: contentEntries.archivedAt,
          deletedAt: contentEntries.deletedAt,
        })
        .from(contentEntries)
        .where(eq(contentEntries.id, draftRev.authorEntryId))
        .for("share")
        .limit(1);

      if (
        !author ||
        author.deletedAt !== null ||
        author.archivedAt !== null ||
        !author.publishedRevisionId
      ) {
        throw Errors.validation([
          {
            path: "authorEntryId",
            code: "author_not_published",
            message: "Author profile must be published before publishing this post",
          },
        ]);
      }
    }

    const now = new Date();
    const nextVersion = entry.version + 1;
    const [updated] = await tx
      .update(contentEntries)
      .set({
        publishedRevisionId: draftRev.id,
        draftRevisionId: null,
        archivedAt: null,
        firstPublishedAt: entry.firstPublishedAt ?? now,
        version: nextVersion,
        updatedAt: now,
      })
      .where(eq(contentEntries.id, entry.id))
      .returning();

    const [event] = await tx
      .insert(outboxEvents)
      .values({
        entryId: entry.id,
        entryVersion: nextVersion,
        eventType: "published",
        payload: {
          entryKind: entry.kind,
          slug: entry.slug,
          scope: entry.scope,
          action: "published",
          entryVersion: nextVersion,
        },
        status: "pending",
      })
      .returning({ id: outboxEvents.id, status: outboxEvents.status });

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "content.published",
      resourceType: entry.kind,
      resourceId: entry.id,
      requestId,
      metadata: {
        publishedRevisionId: draftRev.id,
        version: nextVersion,
        eventId: event.id,
        ...(input.reviewRef ? { reviewRef: input.reviewRef } : {}),
      },
    });

    return {
      id: updated.id,
      kind: updated.kind,
      slug: updated.slug,
      status: computeEntryStatus(updated),
      version: updated.version,
      hasDraftChanges: updated.draftRevisionId !== null,
      publishedRevisionId: updated.publishedRevisionId,
      eventId: event.id,
      syncStatus: event.status,
    };
  });
}

export async function archiveAdminContent(
  db: Database,
  kind: ContentKind,
  idOrSingleton: string | "singleton",
  actor: AdminActor,
  ifMatchVersion: number,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const entry = await lockEntryForUpdate(tx, kind, idOrSingleton);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }
    if (!entry.publishedRevisionId) {
      throw Errors.conflict("Only published entries can be archived");
    }

    // Active public reference guards
    if (kind === "category" || kind === "tag") {
      const [ref] = await tx
        .select({ id: contentEntries.id })
        .from(revisionTaxonomies)
        .innerJoin(
          contentEntries,
          eq(contentEntries.publishedRevisionId, revisionTaxonomies.revisionId),
        )
        .where(
          and(
            eq(revisionTaxonomies.taxonomyEntryId, entry.id),
            isNotNull(contentEntries.publishedRevisionId),
            isNull(contentEntries.archivedAt),
            isNull(contentEntries.deletedAt),
          ),
        )
        .limit(1);
      if (ref) {
        throw Errors.conflict(
          "Taxonomy is currently referenced by published content and cannot be archived",
        );
      }
    }

    if (kind === "profile") {
      const [postRef] = await tx
        .select({ id: contentEntries.id })
        .from(contentEntries)
        .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
        .where(
          and(
            eq(contentEntries.kind, "post"),
            isNotNull(contentEntries.publishedRevisionId),
            isNull(contentEntries.archivedAt),
            isNull(contentEntries.deletedAt),
            eq(contentRevisions.authorEntryId, entry.id),
          ),
        )
        .limit(1);
      if (postRef) {
        throw Errors.conflict(
          "Profile is referenced as author by published posts and cannot be archived",
        );
      }
    }

    const now = new Date();
    const nextVersion = entry.version + 1;
    const retainedDraftId = entry.draftRevisionId ?? entry.publishedRevisionId;

    const [updated] = await tx
      .update(contentEntries)
      .set({
        publishedRevisionId: null,
        draftRevisionId: retainedDraftId,
        archivedAt: now,
        version: nextVersion,
        updatedAt: now,
      })
      .where(eq(contentEntries.id, entry.id))
      .returning();

    const [event] = await tx
      .insert(outboxEvents)
      .values({
        entryId: entry.id,
        entryVersion: nextVersion,
        eventType: "archived",
        payload: {
          entryKind: entry.kind,
          slug: entry.slug,
          scope: entry.scope,
          action: "archived",
          entryVersion: nextVersion,
        },
        status: "pending",
      })
      .returning({ id: outboxEvents.id, status: outboxEvents.status });

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "content.archived",
      resourceType: entry.kind,
      resourceId: entry.id,
      requestId,
      metadata: { version: nextVersion, eventId: event.id },
    });

    return {
      id: updated.id,
      kind: updated.kind,
      slug: updated.slug,
      status: computeEntryStatus(updated),
      version: updated.version,
      hasDraftChanges: updated.draftRevisionId !== null,
      publishedRevisionId: null,
      eventId: event.id,
      syncStatus: event.status,
    };
  });
}

export async function restoreAdminContent(
  db: Database,
  kind: ContentKind,
  idOrSingleton: string | "singleton",
  actor: AdminActor,
  ifMatchVersion: number,
  requestId: string,
) {
  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const entry = await lockEntryForUpdate(tx, kind, idOrSingleton);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }
    if (!entry.archivedAt) {
      throw Errors.conflict("Only archived entries can be restored");
    }

    const now = new Date();
    const nextVersion = entry.version + 1;

    const [updated] = await tx
      .update(contentEntries)
      .set({
        archivedAt: null,
        version: nextVersion,
        updatedAt: now,
      })
      .where(eq(contentEntries.id, entry.id))
      .returning();

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "content.restored",
      resourceType: entry.kind,
      resourceId: entry.id,
      requestId,
      metadata: { version: nextVersion },
    });

    return {
      id: updated.id,
      kind: updated.kind,
      slug: updated.slug,
      status: computeEntryStatus(updated),
      version: updated.version,
      hasDraftChanges: updated.draftRevisionId !== null,
      publishedRevisionId: null,
      eventId: null,
      syncStatus: null,
    };
  });
}

export async function deleteAdminContent(
  db: Database,
  kind: ContentKind,
  id: string,
  actor: AdminActor,
  ifMatchVersion: number,
  requestId: string,
) {
  if (kind === "profile" || kind === "settings") {
    throw Errors.conflict("Singleton entries cannot be deleted");
  }

  return db.transaction(async (tx) => {
    await assertActiveActorInTransaction(tx, actor.userId, "owner");
    const entry = await lockEntryForUpdate(tx, kind, id);
    if (entry.version !== ifMatchVersion) {
      throw Errors.versionConflict();
    }
    if (entry.publishedRevisionId !== null) {
      throw Errors.conflict("Published entries must be archived before deletion");
    }

    if (kind === "category" || kind === "tag") {
      const [ref] = await tx
        .select({ id: contentEntries.id })
        .from(revisionTaxonomies)
        .innerJoin(
          contentEntries,
          or(
            eq(contentEntries.draftRevisionId, revisionTaxonomies.revisionId),
            eq(contentEntries.publishedRevisionId, revisionTaxonomies.revisionId),
          ),
        )
        .where(
          and(eq(revisionTaxonomies.taxonomyEntryId, entry.id), isNull(contentEntries.deletedAt)),
        )
        .limit(1);
      if (ref) {
        throw Errors.conflict("Taxonomy is referenced by existing content and cannot be deleted");
      }
    }

    const now = new Date();
    const nextVersion = entry.version + 1;
    await tx
      .update(contentEntries)
      .set({
        deletedAt: now,
        version: nextVersion,
        updatedAt: now,
      })
      .where(eq(contentEntries.id, entry.id));

    await recordAuditLog(tx, {
      actorUserId: actor.userId,
      action: "content.deleted",
      resourceType: entry.kind,
      resourceId: entry.id,
      requestId,
      metadata: { slug: entry.slug, version: nextVersion },
    });
  });
}

// ======================= PUBLIC QUERIES =======================

async function loadPublicMediaLinks(db: DbLike, revisionId: string) {
  const rows = await db
    .select({
      purpose: revisionMediaLinks.purpose,
      position: revisionMediaLinks.position,
      altOverride: revisionMediaLinks.altOverride,
      asset: mediaAssets,
    })
    .from(revisionMediaLinks)
    .innerJoin(mediaAssets, eq(mediaAssets.id, revisionMediaLinks.mediaId))
    .where(
      and(
        eq(revisionMediaLinks.revisionId, revisionId),
        eq(mediaAssets.state, "ready"),
        eq(mediaAssets.visibility, "public_eligible"),
      ),
    )
    .orderBy(asc(revisionMediaLinks.position));

  return rows;
}

async function loadPublicTaxonomiesForRevision(db: DbLike, revisionId: string) {
  const rows = await db
    .select({
      kind: contentEntries.kind,
      scope: contentEntries.scope,
      slug: contentEntries.slug,
      payload: contentRevisions.payload,
      title: contentRevisions.title,
    })
    .from(revisionTaxonomies)
    .innerJoin(contentEntries, eq(contentEntries.id, revisionTaxonomies.taxonomyEntryId))
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(revisionTaxonomies.revisionId, revisionId),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .orderBy(asc(contentRevisions.sortOrder), asc(contentEntries.slug));

  const categories = rows
    .filter((r) => r.kind === "category")
    .map((r) => ({
      slug: r.slug,
      label: typeof r.payload.label === "string" ? r.payload.label : r.title,
      description: typeof r.payload.description === "string" ? r.payload.description : null,
      scope: r.scope as "project" | "post",
    }));

  const tags = rows
    .filter((r) => r.kind === "tag")
    .map((r) => ({
      slug: r.slug,
      label: typeof r.payload.label === "string" ? r.payload.label : r.title,
      description: typeof r.payload.description === "string" ? r.payload.description : null,
      scope: r.scope as "project" | "post",
    }));

  return { categories, tags };
}

async function loadPublicSeo(
  db: DbLike,
  revisionId: string,
  fallbackTitle: string,
  fallbackDescription: string | null,
  fallbackCover: ReturnType<typeof toPublicMediaRef> | null,
) {
  const [seoRow] = await db
    .select()
    .from(contentSeo)
    .where(eq(contentSeo.revisionId, revisionId))
    .limit(1);

  let ogImage = fallbackCover;
  if (seoRow?.ogMediaId) {
    const [asset] = await db
      .select()
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, seoRow.ogMediaId),
          eq(mediaAssets.state, "ready"),
          eq(mediaAssets.visibility, "public_eligible"),
        ),
      )
      .limit(1);
    if (asset) {
      ogImage = toPublicMediaRef(asset);
    }
  }

  return {
    metaTitle: seoRow?.metaTitle ?? fallbackTitle,
    metaDescription: seoRow?.metaDescription ?? fallbackDescription,
    ogImage,
    indexPolicy: (seoRow?.indexPolicy ?? "index") as "index" | "noindex",
  };
}

export async function getPublicProfile(db: Database) {
  const [row] = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "profile"),
        eq(contentEntries.scope, ""),
        eq(contentEntries.slug, "default"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw Errors.notFound("Public profile is not published");
  }

  const media = await loadPublicMediaLinks(db, row.rev.id);
  const portraitRow = media.find((m) => m.purpose === "portrait");
  const resumeRow = media.find((m) => m.purpose === "resume_pdf");
  const payload = row.rev.payload;

  return {
    displayName: String(payload.displayName ?? row.rev.title),
    headline: String(payload.headline ?? ""),
    bio: typeof payload.bio === "string" ? payload.bio : null,
    locationLabel: typeof payload.locationLabel === "string" ? payload.locationLabel : null,
    publicEmail: typeof payload.publicEmail === "string" ? payload.publicEmail : null,
    links: Array.isArray(payload.links)
      ? (payload.links as Array<{ label: string; url: string }>)
      : [],
    portrait: portraitRow ? toPublicMediaRef(portraitRow.asset, portraitRow.altOverride) : null,
    resumePdf: resumeRow ? toPublicMediaRef(resumeRow.asset, resumeRow.altOverride) : null,
    updatedAt: row.entry.updatedAt.toISOString(),
  };
}

export async function getPublicSettings(db: Database) {
  const [row] = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "settings"),
        eq(contentEntries.scope, ""),
        eq(contentEntries.slug, "default"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw Errors.notFound("Public settings are not published");
  }

  const payload = row.rev.payload;
  let defaultOgMedia: ReturnType<typeof toPublicMediaRef> | null = null;
  if (typeof payload.defaultOgMediaId === "string") {
    const [asset] = await db
      .select()
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, payload.defaultOgMediaId),
          eq(mediaAssets.state, "ready"),
          eq(mediaAssets.visibility, "public_eligible"),
        ),
      )
      .limit(1);
    if (asset) {
      defaultOgMedia = toPublicMediaRef(asset);
    }
  }

  return {
    siteName: String(payload.siteName ?? row.rev.title),
    siteDescription: String(payload.siteDescription ?? ""),
    defaultOgMedia,
    contactFormEnabled: Boolean(payload.contactFormEnabled ?? false),
    publicLinks: Array.isArray(payload.publicLinks)
      ? (payload.publicLinks as Array<{ label: string; url: string }>)
      : [],
    navigation: Array.isArray(payload.navigation)
      ? (payload.navigation as Array<{
          path: "/" | "/about" | "/projects" | "/blog" | "/resume" | "/contact";
          label: string;
        }>)
      : [],
    siteIndexable: Boolean(payload.siteIndexable ?? false),
  };
}

export async function listPublicExperiences(
  db: Database,
  query: { page: number; pageSize: number },
) {
  const whereClause = and(
    eq(contentEntries.kind, "experience"),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
  );

  const [{ total }] = await db.select({ total: count() }).from(contentEntries).where(whereClause);

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause)
    .orderBy(
      asc(contentRevisions.sortOrder),
      desc(sql`${contentRevisions.payload}->>'startDate'`),
      desc(contentEntries.id),
    )
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map(({ entry, rev }) => ({
      slug: entry.slug,
      organizationName: String(rev.payload.organizationName ?? ""),
      jobTitle: String(rev.payload.jobTitle ?? ""),
      startDate: String(rev.payload.startDate ?? ""),
      endDate: typeof rev.payload.endDate === "string" ? rev.payload.endDate : null,
      highlights: Array.isArray(rev.payload.highlights) ? (rev.payload.highlights as string[]) : [],
      sortOrder: rev.sortOrder,
    })),
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function listPublicSkills(
  db: Database,
  query: { page: number; pageSize: number; group?: string },
) {
  const conditions = [
    eq(contentEntries.kind, "skill"),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
  ];
  if (query.group) {
    conditions.push(sql`${contentRevisions.payload}->>'group' = ${query.group}`);
  }
  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause);

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause)
    .orderBy(asc(contentRevisions.sortOrder), asc(contentEntries.slug), asc(contentEntries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map(({ entry, rev }) => ({
      slug: entry.slug,
      name: String(rev.payload.name ?? rev.title),
      group: String(rev.payload.group ?? ""),
      description: typeof rev.payload.description === "string" ? rev.payload.description : null,
      sortOrder: rev.sortOrder,
    })),
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function listPublicProjects(
  db: Database,
  query: { page: number; pageSize: number; category?: string; featured?: boolean },
) {
  const conditions = [
    eq(contentEntries.kind, "project"),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
  ];
  if (query.featured !== undefined) {
    conditions.push(eq(contentRevisions.isFeatured, query.featured));
  }
  if (query.category) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM revision_taxonomies rt
        INNER JOIN content_entries te ON te.id = rt.taxonomy_entry_id
        WHERE rt.revision_id = ${contentEntries.publishedRevisionId}
          AND te.kind = 'category'
          AND te.scope = 'project'
          AND te.slug = ${query.category}
          AND te.published_revision_id IS NOT NULL
          AND te.archived_at IS NULL
          AND te.deleted_at IS NULL
      )`,
    );
  }
  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause);

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause)
    .orderBy(
      desc(contentRevisions.isFeatured),
      asc(contentRevisions.sortOrder),
      desc(contentEntries.firstPublishedAt),
      desc(contentEntries.id),
    )
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  const items = await Promise.all(
    rows.map(async ({ entry, rev }) => {
      const [media, { categories, tags }] = await Promise.all([
        loadPublicMediaLinks(db, rev.id),
        loadPublicTaxonomiesForRevision(db, rev.id),
      ]);
      const cover = media.find((m) => m.purpose === "cover");
      return {
        slug: entry.slug,
        title: rev.title,
        summary: rev.summary,
        role: String(rev.payload.role ?? ""),
        period: typeof rev.payload.period === "string" ? rev.payload.period : null,
        stack: Array.isArray(rev.payload.stack) ? (rev.payload.stack as string[]) : [],
        featured: rev.isFeatured,
        cover: cover ? toPublicMediaRef(cover.asset, cover.altOverride) : null,
        categories,
        tags,
        publishedAt: (entry.firstPublishedAt ?? entry.updatedAt).toISOString(),
      };
    }),
  );

  return {
    data: items,
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function getPublicProjectBySlug(db: Database, slug: string) {
  const [row] = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "project"),
        eq(contentEntries.slug, slug),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw Errors.notFound("Project not found");
  }

  const [media, { categories, tags }] = await Promise.all([
    loadPublicMediaLinks(db, row.rev.id),
    loadPublicTaxonomiesForRevision(db, row.rev.id),
  ]);
  const coverRow = media.find((m) => m.purpose === "cover");
  const cover = coverRow ? toPublicMediaRef(coverRow.asset, coverRow.altOverride) : null;
  const gallery = media
    .filter((m) => m.purpose === "gallery")
    .map((m) => toPublicMediaRef(m.asset, m.altOverride));
  const seo = await loadPublicSeo(db, row.rev.id, row.rev.title, row.rev.summary, cover);
  const p = row.rev.payload;

  return {
    slug: row.entry.slug,
    title: row.rev.title,
    summary: row.rev.summary,
    role: String(p.role ?? ""),
    period: typeof p.period === "string" ? p.period : null,
    stack: Array.isArray(p.stack) ? (p.stack as string[]) : [],
    featured: row.rev.isFeatured,
    cover,
    categories,
    tags,
    publishedAt: (row.entry.firstPublishedAt ?? row.entry.updatedAt).toISOString(),
    context: String(p.context ?? ""),
    responsibilities: Array.isArray(p.responsibilities) ? (p.responsibilities as string[]) : [],
    architecture: typeof p.architecture === "string" ? p.architecture : null,
    challenges: Array.isArray(p.challenges) ? (p.challenges as string[]) : [],
    outcomes: Array.isArray(p.outcomes) ? (p.outcomes as string[]) : [],
    links: Array.isArray(p.links) ? (p.links as Array<{ label: string; url: string }>) : [],
    videos: Array.isArray(p.videos)
      ? (p.videos as Array<{
          title: string;
          url: string;
          posterMediaId?: string | null;
          caption?: string | null;
        }>)
      : [],
    body: row.rev.bodyJson,
    gallery,
    seo,
    updatedAt: row.entry.updatedAt.toISOString(),
  };
}

async function loadPublicAuthorSummary(db: DbLike, authorEntryId: string | null) {
  if (!authorEntryId) return null;
  const [row] = await db
    .select({ rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.id, authorEntryId),
        eq(contentEntries.kind, "profile"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!row) return null;
  const media = await loadPublicMediaLinks(db, row.rev.id);
  const portraitRow = media.find((m) => m.purpose === "portrait");
  return {
    displayName: String(row.rev.payload.displayName ?? row.rev.title),
    headline: String(row.rev.payload.headline ?? ""),
    portrait: portraitRow ? toPublicMediaRef(portraitRow.asset, portraitRow.altOverride) : null,
  };
}

async function toPublicPostListItem(
  db: DbLike,
  entry: typeof contentEntries.$inferSelect,
  rev: typeof contentRevisions.$inferSelect,
) {
  const [media, { categories, tags }, author] = await Promise.all([
    loadPublicMediaLinks(db, rev.id),
    loadPublicTaxonomiesForRevision(db, rev.id),
    loadPublicAuthorSummary(db, rev.authorEntryId),
  ]);
  const coverRow = media.find((m) => m.purpose === "cover");
  const readingMinutes =
    typeof rev.payload.readingMinutes === "number" && rev.payload.readingMinutes >= 1
      ? rev.payload.readingMinutes
      : 1;

  return {
    slug: entry.slug,
    title: rev.title,
    summary: rev.summary,
    featured: rev.isFeatured,
    readingMinutes,
    cover: coverRow ? toPublicMediaRef(coverRow.asset, coverRow.altOverride) : null,
    categories,
    tags,
    author,
    publishedAt: (entry.firstPublishedAt ?? entry.updatedAt).toISOString(),
  };
}

export async function listPublicPosts(
  db: Database,
  query: { page: number; pageSize: number; category?: string; tag?: string; featured?: boolean },
) {
  const conditions = [
    eq(contentEntries.kind, "post"),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
  ];
  if (query.featured !== undefined) {
    conditions.push(eq(contentRevisions.isFeatured, query.featured));
  }
  if (query.category) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM revision_taxonomies rt
        INNER JOIN content_entries te ON te.id = rt.taxonomy_entry_id
        WHERE rt.revision_id = ${contentEntries.publishedRevisionId}
          AND te.kind = 'category'
          AND te.scope = 'post'
          AND te.slug = ${query.category}
          AND te.published_revision_id IS NOT NULL
          AND te.archived_at IS NULL
          AND te.deleted_at IS NULL
      )`,
    );
  }
  if (query.tag) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM revision_taxonomies rt
        INNER JOIN content_entries te ON te.id = rt.taxonomy_entry_id
        WHERE rt.revision_id = ${contentEntries.publishedRevisionId}
          AND te.kind = 'tag'
          AND te.scope = 'post'
          AND te.slug = ${query.tag}
          AND te.published_revision_id IS NOT NULL
          AND te.archived_at IS NULL
          AND te.deleted_at IS NULL
      )`,
    );
  }
  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause);

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause)
    .orderBy(desc(contentEntries.firstPublishedAt), desc(contentEntries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  const items = await Promise.all(
    rows.map(({ entry, rev }) => toPublicPostListItem(db, entry, rev)),
  );

  return {
    data: items,
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function getPublicPostBySlug(db: Database, slug: string) {
  const [row] = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "post"),
        eq(contentEntries.slug, slug),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw Errors.notFound("Post not found");
  }

  const base = await toPublicPostListItem(db, row.entry, row.rev);
  const inspected = row.rev.bodyJson ? inspectBody(row.rev.bodyJson) : null;
  const seo = await loadPublicSeo(db, row.rev.id, row.rev.title, row.rev.summary, base.cover);

  return {
    ...base,
    body: row.rev.bodyJson,
    headings: inspected?.headings ?? [],
    seo,
    updatedAt: row.entry.updatedAt.toISOString(),
  };
}

export async function getPublicRelatedPosts(db: Database, slug: string, limit: number) {
  const [source] = await db
    .select({ id: contentEntries.id, publishedRevisionId: contentEntries.publishedRevisionId })
    .from(contentEntries)
    .where(
      and(
        eq(contentEntries.kind, "post"),
        eq(contentEntries.slug, slug),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!source || !source.publishedRevisionId) {
    throw Errors.notFound("Post not found");
  }

  const sourceTax = await db
    .select({ taxonomyEntryId: revisionTaxonomies.taxonomyEntryId })
    .from(revisionTaxonomies)
    .where(eq(revisionTaxonomies.revisionId, source.publishedRevisionId));

  const taxIds = sourceTax.map((t) => t.taxonomyEntryId);

  const overlapExpr =
    taxIds.length > 0
      ? sql<number>`(
          SELECT COUNT(*)::int FROM revision_taxonomies rt
          WHERE rt.revision_id = ${contentEntries.publishedRevisionId}
            AND rt.taxonomy_entry_id IN (${sql.join(
              taxIds.map((id) => sql`${id}::uuid`),
              sql`, `,
            )})
        )`
      : sql<number>`0`;

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "post"),
        ne(contentEntries.id, source.id),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .orderBy(desc(overlapExpr), desc(contentEntries.firstPublishedAt), desc(contentEntries.id))
    .limit(limit);

  return Promise.all(rows.map(({ entry, rev }) => toPublicPostListItem(db, entry, rev)));
}

export async function listPublicTaxonomies(
  db: Database,
  kind: "category" | "tag",
  query: { scope: "project" | "post"; page: number; pageSize: number },
) {
  const whereClause = and(
    eq(contentEntries.kind, kind),
    eq(contentEntries.scope, query.scope),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
  );

  const [{ total }] = await db.select({ total: count() }).from(contentEntries).where(whereClause);

  const rows = await db
    .select({ entry: contentEntries, rev: contentRevisions })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(whereClause)
    .orderBy(asc(contentRevisions.sortOrder), asc(contentEntries.slug), asc(contentEntries.id))
    .limit(query.pageSize)
    .offset((query.page - 1) * query.pageSize);

  return {
    data: rows.map(({ entry, rev }) => ({
      slug: entry.slug,
      label: typeof rev.payload.label === "string" ? rev.payload.label : rev.title,
      description: typeof rev.payload.description === "string" ? rev.payload.description : null,
      scope: entry.scope as "project" | "post",
    })),
    pagination: { page: query.page, pageSize: query.pageSize, total: Number(total ?? 0) },
  };
}

export async function getPublicSitemap(db: Database, query: { cursor?: string; limit: number }) {
  // Respect global siteIndexable switch in published settings
  const [settingsRow] = await db
    .select({ payload: contentRevisions.payload })
    .from(contentEntries)
    .innerJoin(contentRevisions, eq(contentRevisions.id, contentEntries.publishedRevisionId))
    .where(
      and(
        eq(contentEntries.kind, "settings"),
        eq(contentEntries.scope, ""),
        eq(contentEntries.slug, "default"),
        isNotNull(contentEntries.publishedRevisionId),
        isNull(contentEntries.archivedAt),
        isNull(contentEntries.deletedAt),
      ),
    )
    .limit(1);

  if (!settingsRow || settingsRow.payload.siteIndexable !== true) {
    return { data: [], nextCursor: null };
  }

  let decodedCursor: { kind: "project" | "post"; slug: string } | null = null;
  if (query.cursor) {
    decodedCursor = decodeSitemapCursor(query.cursor);
    if (!decodedCursor) {
      throw Errors.validation([
        { path: "cursor", code: "invalid_string", message: "Invalid sitemap cursor" },
      ]);
    }
  }

  const conditions = [
    inArray(contentEntries.kind, ["project", "post"]),
    isNotNull(contentEntries.publishedRevisionId),
    isNull(contentEntries.archivedAt),
    isNull(contentEntries.deletedAt),
    sql`COALESCE(${contentSeo.indexPolicy}, 'index') = 'index'`,
  ];

  if (decodedCursor) {
    conditions.push(
      sql`(${contentEntries.kind}::text, ${contentEntries.slug}) > (${decodedCursor.kind}, ${decodedCursor.slug})`,
    );
  }

  const rows = await db
    .select({
      kind: contentEntries.kind,
      slug: contentEntries.slug,
      updatedAt: contentEntries.updatedAt,
    })
    .from(contentEntries)
    .leftJoin(contentSeo, eq(contentSeo.revisionId, contentEntries.publishedRevisionId))
    .where(and(...conditions))
    .orderBy(asc(sql`${contentEntries.kind}::text`), asc(contentEntries.slug))
    .limit(query.limit + 1);

  const hasMore = rows.length > query.limit;
  const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
  const lastItem = pageRows[pageRows.length - 1];

  return {
    data: pageRows.map((row) => ({
      kind: row.kind as "project" | "post",
      slug: row.slug,
      lastModified: row.updatedAt.toISOString(),
    })),
    nextCursor:
      hasMore && lastItem
        ? encodeSitemapCursor(lastItem.kind as "project" | "post", lastItem.slug)
        : null,
  };
}
