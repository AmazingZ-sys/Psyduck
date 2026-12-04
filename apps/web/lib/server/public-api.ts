import { cache } from "react";
import {
  paginatedEnvelope,
  publicExperienceSchema,
  publicPostDetailSchema,
  publicPostListItemSchema,
  publicProfileSchema,
  publicProjectDetailSchema,
  publicProjectListItemSchema,
  publicSettingsSchema,
  publicSitemapResponseSchema,
  publicSkillSchema,
  publicTaxonomySchema,
  slugSchema,
} from "@psyduck/contracts";
import { normalizeSiteUrl } from "@psyduck/seo";
import { z } from "zod";
import {
  filterResumePosts,
  filterResumeProjects,
  getResumePostBySlug,
  getResumeProjectBySlug,
  getResumeRelatedPosts,
  RESUME_EXPERIENCES,
  RESUME_POST_CATEGORIES,
  RESUME_POST_DETAILS,
  RESUME_POST_TAGS,
  RESUME_PROFILE,
  RESUME_PROJECT_CATEGORIES,
  RESUME_PROJECT_DETAILS,
  RESUME_SETTINGS,
  RESUME_SKILLS,
} from "@/features/public/data/resume-content";

export type PublicProfile = z.infer<typeof publicProfileSchema>;
export type PublicSettings = z.infer<typeof publicSettingsSchema>;
export type PublicExperience = z.infer<typeof publicExperienceSchema>;
export type PublicSkill = z.infer<typeof publicSkillSchema>;
export type PublicProjectListItem = z.infer<typeof publicProjectListItemSchema>;
export type PublicProjectDetail = z.infer<typeof publicProjectDetailSchema>;
export type PublicPostListItem = z.infer<typeof publicPostListItemSchema>;
export type PublicPostDetail = z.infer<typeof publicPostDetailSchema>;
export type PublicTaxonomy = z.infer<typeof publicTaxonomySchema>;
export type PublicSitemapItem = z.infer<typeof publicSitemapResponseSchema>["data"][number];
export type PublicMediaRef = NonNullable<PublicProjectListItem["cover"]>;

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface PublicListResult<T> {
  data: T[];
  pagination: PaginationMeta;
  degraded: boolean;
}

export const PUBLIC_REVALIDATE_SECONDS = 300;

export class PublicApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(message: string, status: number, code: string, requestId: string | null) {
    super(message);
    this.name = "PublicApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export function getApiOrigin(): string {
  const configured = process.env.API_ORIGIN ?? "http://127.0.0.1:4000";
  return configured.replace(/\/+$/, "");
}

export function getTrustedSiteUrl(): string | null {
  return normalizeSiteUrl(process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? null);
}

export function isSiteEffectivelyIndexable(settings: PublicSettings | null): boolean {
  if (!settings?.siteIndexable) return false;
  return process.env.NODE_ENV === "production";
}

interface FetchPublicOptions {
  tags?: string[];
  revalidate?: number | false;
  noStore?: boolean;
}

type FetchOutcome<T> = { kind: "ok"; value: T } | { kind: "not_found" } | { kind: "degraded" };

async function fetchPublicJson<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  options: FetchPublicOptions = {},
): Promise<FetchOutcome<z.infer<TSchema>>> {
  const url = `${getApiOrigin()}${path}`;
  const init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } } = {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
  };

  if (options.noStore) {
    init.cache = "no-store";
  } else {
    init.next = {
      revalidate: options.revalidate ?? PUBLIC_REVALIDATE_SECONDS,
      ...(options.tags?.length ? { tags: options.tags } : {}),
    };
  }

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    // Allow static builds and standalone web-only previews to render graceful built-in resume content.
    return { kind: "degraded" };
  }

  const requestId = response.headers.get("x-request-id");

  if (response.status === 404) {
    return { kind: "not_found" };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj =
      body && typeof body === "object" && "error" in body
        ? (body as { error?: { code?: string; message?: string; requestId?: string } }).error
        : undefined;
    const code = errObj?.code ?? `HTTP_${response.status}`;
    const message = errObj?.message ?? `Public API request failed (${response.status})`;

    // Degrade gracefully when the upstream API, database, or proxy origin (e.g. Cloudflare 52x)
    // is temporarily unavailable during static prerendering or standalone web-only previews.
    if (
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      (response.status >= 520 && response.status <= 530)
    ) {
      return { kind: "degraded" };
    }

    throw new PublicApiError(message, response.status, code, errObj?.requestId ?? requestId);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new PublicApiError(
      `Public API contract mismatch for ${path}`,
      502,
      "CONTRACT_MISMATCH",
      requestId,
    );
  }

  return { kind: "ok", value: parsed.data };
}

const profileEnvelope = z.strictObject({ data: publicProfileSchema });
const settingsEnvelope = z.strictObject({ data: publicSettingsSchema });
const projectDetailEnvelope = z.strictObject({ data: publicProjectDetailSchema });
const postDetailEnvelope = z.strictObject({ data: publicPostDetailSchema });
const relatedPostsEnvelope = z.strictObject({ data: z.array(publicPostListItemSchema) });

const experiencesPaginated = paginatedEnvelope(publicExperienceSchema);
const skillsPaginated = paginatedEnvelope(publicSkillSchema);
const projectsPaginated = paginatedEnvelope(publicProjectListItemSchema);
const postsPaginated = paginatedEnvelope(publicPostListItemSchema);
const taxonomyPaginated = paginatedEnvelope(publicTaxonomySchema);

const hasPublishedCmsProjects = cache(async (): Promise<boolean> => {
  const probe = await fetchPublicJson(
    "/api/v1/public/projects?page=1&pageSize=1",
    projectsPaginated,
    {
      tags: ["projects"],
    },
  );
  return probe.kind === "ok" && probe.value.pagination.total > 0;
});

const hasPublishedCmsPosts = cache(async (): Promise<boolean> => {
  const probe = await fetchPublicJson("/api/v1/public/posts?page=1&pageSize=1", postsPaginated, {
    tags: ["posts"],
  });
  return probe.kind === "ok" && probe.value.pagination.total > 0;
});

export const getPublicSettingsData = cache(async (): Promise<PublicSettings | null> => {
  const result = await fetchPublicJson("/api/v1/public/settings", settingsEnvelope, {
    tags: ["settings"],
  });
  return result.kind === "ok" ? result.value.data : RESUME_SETTINGS;
});

export const getPublicProfileData = cache(async (): Promise<PublicProfile | null> => {
  const result = await fetchPublicJson("/api/v1/public/profile", profileEnvelope, {
    tags: ["profile"],
  });
  return result.kind === "ok" ? result.value.data : RESUME_PROFILE;
});

export const getPublicExperiencesData = cache(
  async (page = 1, pageSize = 50): Promise<PublicListResult<PublicExperience>> => {
    const clampedSize = Math.min(50, Math.max(1, pageSize));
    const query = new URLSearchParams({ page: String(page), pageSize: String(clampedSize) });
    const result = await fetchPublicJson(
      `/api/v1/public/experiences?${query.toString()}`,
      experiencesPaginated,
      { tags: ["experiences"] },
    );
    if (result.kind === "ok" && result.value.pagination.total > 0) {
      return { ...result.value, degraded: false };
    }
    const start = (page - 1) * clampedSize;
    return {
      data: RESUME_EXPERIENCES.slice(start, start + clampedSize),
      pagination: { page, pageSize: clampedSize, total: RESUME_EXPERIENCES.length },
      degraded: result.kind === "degraded",
    };
  },
);

export const getPublicSkillsData = cache(
  async (options?: {
    group?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PublicListResult<PublicSkill>> => {
    const page = options?.page ?? 1;
    const pageSize = Math.min(50, Math.max(1, options?.pageSize ?? 50));
    const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (options?.group) query.set("group", options.group);
    const result = await fetchPublicJson(
      `/api/v1/public/skills?${query.toString()}`,
      skillsPaginated,
      { tags: ["skills"] },
    );
    if (result.kind === "ok" && result.value.pagination.total > 0) {
      return { ...result.value, degraded: false };
    }
    const filtered = options?.group
      ? RESUME_SKILLS.filter((s) => s.group === options.group)
      : RESUME_SKILLS;
    const start = (page - 1) * pageSize;
    return {
      data: filtered.slice(start, start + pageSize),
      pagination: { page, pageSize, total: filtered.length },
      degraded: result.kind === "degraded",
    };
  },
);

export async function getPublicProjectsData(options?: {
  page?: number;
  pageSize?: number;
  category?: string;
  featured?: boolean;
  noStore?: boolean;
}): Promise<PublicListResult<PublicProjectListItem>> {
  const page = options?.page ?? 1;
  const pageSize = Math.min(50, Math.max(1, options?.pageSize ?? 9));
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (options?.category) query.set("category", options.category);
  if (options?.featured !== undefined) query.set("featured", String(options.featured));
  const hasDynamicFilters = Boolean(
    options?.category || options?.featured !== undefined || page > 1,
  );
  const result = await fetchPublicJson(
    `/api/v1/public/projects?${query.toString()}`,
    projectsPaginated,
    {
      tags: ["projects", "taxonomy"],
      noStore: options?.noStore ?? hasDynamicFilters,
    },
  );
  if (result.kind === "ok" && result.value.data.length > 0) {
    return { ...result.value, degraded: false };
  }
  if (result.kind === "ok" && (await hasPublishedCmsProjects())) {
    return { ...result.value, degraded: false };
  }
  return {
    ...filterResumeProjects({
      category: options?.category,
      featured: options?.featured,
      page,
      pageSize,
    }),
    degraded: result.kind === "degraded",
  };
}

export const getPublicProjectDetailData = cache(
  async (slug: string): Promise<PublicProjectDetail | null> => {
    if (!slugSchema.safeParse(slug).success) return null;
    const result = await fetchPublicJson(
      `/api/v1/public/projects/${encodeURIComponent(slug)}`,
      projectDetailEnvelope,
      { tags: ["projects", `project:${slug}`, "taxonomy"] },
    );
    if (result.kind === "ok") {
      return result.value.data;
    }
    if (await hasPublishedCmsProjects()) {
      return null;
    }
    return getResumeProjectBySlug(slug);
  },
);

export async function getPublicPostsData(options?: {
  page?: number;
  pageSize?: number;
  category?: string;
  tag?: string;
  featured?: boolean;
  noStore?: boolean;
}): Promise<PublicListResult<PublicPostListItem>> {
  const page = options?.page ?? 1;
  const pageSize = Math.min(50, Math.max(1, options?.pageSize ?? 9));
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (options?.category) query.set("category", options.category);
  if (options?.tag) query.set("tag", options.tag);
  if (options?.featured !== undefined) query.set("featured", String(options.featured));
  const hasDynamicFilters = Boolean(
    options?.category || options?.tag || options?.featured !== undefined || page > 1,
  );
  const result = await fetchPublicJson(`/api/v1/public/posts?${query.toString()}`, postsPaginated, {
    tags: ["posts", "profile", "taxonomy"],
    noStore: options?.noStore ?? hasDynamicFilters,
  });
  if (result.kind === "ok" && result.value.data.length > 0) {
    return { ...result.value, degraded: false };
  }
  if (result.kind === "ok" && (await hasPublishedCmsPosts())) {
    return { ...result.value, degraded: false };
  }
  return {
    ...filterResumePosts({
      category: options?.category,
      tag: options?.tag,
      featured: options?.featured,
      page,
      pageSize,
    }),
    degraded: result.kind === "degraded",
  };
}

export const getPublicPostDetailData = cache(
  async (slug: string): Promise<PublicPostDetail | null> => {
    if (!slugSchema.safeParse(slug).success) return null;
    const result = await fetchPublicJson(
      `/api/v1/public/posts/${encodeURIComponent(slug)}`,
      postDetailEnvelope,
      { tags: ["posts", `post:${slug}`, "profile", "taxonomy"] },
    );
    if (result.kind === "ok") {
      return result.value.data;
    }
    if (await hasPublishedCmsPosts()) {
      return null;
    }
    return getResumePostBySlug(slug);
  },
);

export const getPublicRelatedPostsData = cache(
  async (slug: string, limit = 3): Promise<PublicPostListItem[]> => {
    if (!slugSchema.safeParse(slug).success) return [];
    const result = await fetchPublicJson(
      `/api/v1/public/posts/${encodeURIComponent(slug)}/related?limit=${limit}`,
      relatedPostsEnvelope,
      { tags: ["posts", `post:${slug}`, "profile"] },
    );
    if (result.kind === "ok") {
      return result.value.data;
    }
    if (await hasPublishedCmsPosts()) {
      return [];
    }
    return getResumeRelatedPosts(slug, limit);
  },
);

export const getPublicTaxonomiesData = cache(
  async (kind: "categories" | "tags", scope: "project" | "post"): Promise<PublicTaxonomy[]> => {
    const query = new URLSearchParams({ scope, page: "1", pageSize: "50" });
    const result = await fetchPublicJson(
      `/api/v1/public/${kind}?${query.toString()}`,
      taxonomyPaginated,
      { tags: ["taxonomy"] },
    );
    if (result.kind === "ok" && result.value.data.length > 0) {
      return result.value.data;
    }
    const hasCms =
      scope === "project" ? await hasPublishedCmsProjects() : await hasPublishedCmsPosts();
    if (hasCms) {
      return [];
    }
    if (scope === "project" && kind === "categories") {
      return RESUME_PROJECT_CATEGORIES;
    }
    if (scope === "post" && kind === "categories") {
      return RESUME_POST_CATEGORIES;
    }
    if (scope === "post" && kind === "tags") {
      return RESUME_POST_TAGS;
    }
    return [];
  },
);

export async function getPublicSitemapEntries(): Promise<PublicSitemapItem[]> {
  const collected: PublicSitemapItem[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 50; page++) {
    const query = new URLSearchParams({ limit: "100" });
    if (cursor) query.set("cursor", cursor);
    const result = await fetchPublicJson(
      `/api/v1/public/sitemap?${query.toString()}`,
      publicSitemapResponseSchema,
      { tags: ["sitemap", "settings", "projects", "posts"] },
    );
    if (result.kind !== "ok") break;
    collected.push(...result.value.data);
    cursor = result.value.nextCursor;
    if (!cursor) break;
  }
  if (collected.length > 0) {
    return collected;
  }
  return [
    ...RESUME_PROJECT_DETAILS.map((p) => ({
      kind: "project" as const,
      slug: p.slug,
      lastModified: p.updatedAt,
    })),
    ...RESUME_POST_DETAILS.map((p) => ({
      kind: "post" as const,
      slug: p.slug,
      lastModified: p.updatedAt,
    })),
  ];
}
