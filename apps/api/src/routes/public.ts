import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  apiErrorResponseSchema,
  contactMessageAcceptedSchema,
  contactMessageCreateSchema,
  dataEnvelope,
  idSchema,
  mediaVariantSchema,
  pageQuerySchema,
  paginatedEnvelope,
  publicExperienceSchema,
  publicPostDetailSchema,
  publicPostListItemSchema,
  publicPostsQuerySchema,
  publicProfileSchema,
  publicProjectDetailSchema,
  publicProjectListItemSchema,
  publicProjectsQuerySchema,
  publicRelatedPostsQuerySchema,
  publicSettingsSchema,
  publicSitemapQuerySchema,
  publicSitemapResponseSchema,
  publicSkillSchema,
  publicSkillsQuerySchema,
  publicTaxonomyQuerySchema,
  publicTaxonomySchema,
  serviceStatusSchema,
  slugSchema,
  type ServiceStatus,
} from "@psyduck/contracts";
import type { Database } from "@psyduck/database";
import type { AppBindings } from "../context.js";
import { Errors, openapiValidationHook } from "../lib/errors.js";
import { assertTrustedOrigin } from "../lib/http.js";
import type { ApiRuntimeHandle } from "../runtime-handle.js";
import { unwrapRuntime } from "../runtime.js";
import {
  getPublicPostBySlug,
  getPublicProfile,
  getPublicProjectBySlug,
  getPublicRelatedPosts,
  getPublicSettings,
  getPublicSitemap,
  listPublicExperiences,
  listPublicPosts,
  listPublicProjects,
  listPublicSkills,
  listPublicTaxonomies,
} from "../services/content.js";
import { readMediaBytes } from "../services/media.js";
import { submitPublicContactMessage } from "../services/operations.js";

const errorResponses = {
  400: {
    description: "Bad request",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  404: {
    description: "Not found",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  422: {
    description: "Validation failed",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  429: {
    description: "Rate limit exceeded",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  503: {
    description: "Service unavailable",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
} as const;

const serviceStatusRoute = createRoute({
  method: "get",
  path: "/api/v1/public/status",
  operationId: "getPublicServiceStatus",
  tags: ["Public"],
  responses: {
    200: {
      description: "The API process is responding.",
      content: { "application/json": { schema: serviceStatusSchema } },
    },
  },
});

const getProfileRoute = createRoute({
  method: "get",
  path: "/api/v1/public/profile",
  operationId: "getPublicProfile",
  tags: ["Public"],
  responses: {
    200: {
      description: "Published public profile.",
      content: { "application/json": { schema: dataEnvelope(publicProfileSchema) } },
    },
    404: errorResponses[404],
    503: errorResponses[503],
  },
});

const listExperiencesRoute = createRoute({
  method: "get",
  path: "/api/v1/public/experiences",
  operationId: "listPublicExperiences",
  tags: ["Public"],
  request: { query: pageQuerySchema },
  responses: {
    200: {
      description: "Published experiences ordered recent first.",
      content: { "application/json": { schema: paginatedEnvelope(publicExperienceSchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const listSkillsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/skills",
  operationId: "listPublicSkills",
  tags: ["Public"],
  request: { query: publicSkillsQuerySchema },
  responses: {
    200: {
      description: "Published skills.",
      content: { "application/json": { schema: paginatedEnvelope(publicSkillSchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getSettingsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/settings",
  operationId: "getPublicSettings",
  tags: ["Public"],
  responses: {
    200: {
      description: "Published public site settings.",
      content: { "application/json": { schema: dataEnvelope(publicSettingsSchema) } },
    },
    404: errorResponses[404],
    503: errorResponses[503],
  },
});

const listProjectsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/projects",
  operationId: "listPublicProjects",
  tags: ["Public"],
  request: { query: publicProjectsQuerySchema },
  responses: {
    200: {
      description: "Published projects.",
      content: { "application/json": { schema: paginatedEnvelope(publicProjectListItemSchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getProjectRoute = createRoute({
  method: "get",
  path: "/api/v1/public/projects/{slug}",
  operationId: "getPublicProject",
  tags: ["Public"],
  request: { params: z.strictObject({ slug: slugSchema }) },
  responses: {
    200: {
      description: "Published project detail.",
      content: { "application/json": { schema: dataEnvelope(publicProjectDetailSchema) } },
    },
    404: errorResponses[404],
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const listPostsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/posts",
  operationId: "listPublicPosts",
  tags: ["Public"],
  request: { query: publicPostsQuerySchema },
  responses: {
    200: {
      description: "Published blog posts.",
      content: { "application/json": { schema: paginatedEnvelope(publicPostListItemSchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getPostRoute = createRoute({
  method: "get",
  path: "/api/v1/public/posts/{slug}",
  operationId: "getPublicPost",
  tags: ["Public"],
  request: { params: z.strictObject({ slug: slugSchema }) },
  responses: {
    200: {
      description: "Published blog post detail with TOC headings and SEO.",
      content: { "application/json": { schema: dataEnvelope(publicPostDetailSchema) } },
    },
    404: errorResponses[404],
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getRelatedPostsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/posts/{slug}/related",
  operationId: "getPublicRelatedPosts",
  tags: ["Public"],
  request: {
    params: z.strictObject({ slug: slugSchema }),
    query: publicRelatedPostsQuerySchema,
  },
  responses: {
    200: {
      description: "Related published posts ranked by shared taxonomy and recency.",
      content: { "application/json": { schema: dataEnvelope(z.array(publicPostListItemSchema)) } },
    },
    404: errorResponses[404],
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const listCategoriesRoute = createRoute({
  method: "get",
  path: "/api/v1/public/categories",
  operationId: "listPublicCategories",
  tags: ["Public"],
  request: { query: publicTaxonomyQuerySchema },
  responses: {
    200: {
      description: "Published categories for project or post scope.",
      content: { "application/json": { schema: paginatedEnvelope(publicTaxonomySchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const listTagsRoute = createRoute({
  method: "get",
  path: "/api/v1/public/tags",
  operationId: "listPublicTags",
  tags: ["Public"],
  request: { query: publicTaxonomyQuerySchema },
  responses: {
    200: {
      description: "Published tags for project or post scope.",
      content: { "application/json": { schema: paginatedEnvelope(publicTaxonomySchema) } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getSitemapRoute = createRoute({
  method: "get",
  path: "/api/v1/public/sitemap",
  operationId: "getPublicSitemap",
  tags: ["Public"],
  request: { query: publicSitemapQuerySchema },
  responses: {
    200: {
      description: "Keyset-paginated list of indexable published content entries.",
      content: { "application/json": { schema: publicSitemapResponseSchema } },
    },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const getPublicMediaRoute = createRoute({
  method: "get",
  path: "/api/v1/public/media/{id}/{variant}",
  operationId: "getPublicMediaFile",
  tags: ["Public"],
  request: {
    params: z.strictObject({
      id: idSchema,
      variant: mediaVariantSchema,
    }),
  },
  responses: {
    200: { description: "Authorized public media binary stream." },
    206: { description: "Partial content response for PDF Range requests." },
    404: errorResponses[404],
    416: { description: "Range not satisfiable." },
    422: errorResponses[422],
    503: errorResponses[503],
  },
});

const submitContactMessageRoute = createRoute({
  method: "post",
  path: "/api/v1/public/contact-messages",
  operationId: "submitPublicContactMessage",
  tags: ["Public"],
  request: {
    headers: z.object({
      "idempotency-key": z.string().min(16).max(128),
    }),
    body: {
      required: true,
      content: { "application/json": { schema: contactMessageCreateSchema } },
    },
  },
  responses: {
    202: {
      description: "Contact message accepted without echoing submitted personal data.",
      content: { "application/json": { schema: dataEnvelope(contactMessageAcceptedSchema) } },
    },
    400: errorResponses[400],
    403: {
      description: "Forbidden",
      content: { "application/json": { schema: apiErrorResponseSchema } },
    },
    409: {
      description: "Idempotency conflict",
      content: { "application/json": { schema: apiErrorResponseSchema } },
    },
    422: errorResponses[422],
    429: errorResponses[429],
    503: errorResponses[503],
  },
});

function parseSingleByteRange(
  rangeHeader: string,
  totalSize: number,
): { start: number; end: number } | "invalid" {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return "invalid";
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") return "invalid";

  let start: number;
  let end: number;
  if (rawStart === "") {
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return "invalid";
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd === "" ? totalSize - 1 : Number.parseInt(rawEnd, 10);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end < start ||
    start >= totalSize
  ) {
    return "invalid";
  }

  return { start, end: Math.min(end, totalSize - 1) };
}

export function createPublicRoutes(handle: ApiRuntimeHandle) {
  const deps = unwrapRuntime(handle);
  const router = new OpenAPIHono<AppBindings>({ defaultHook: openapiValidationHook });

  const requireDb = (): Database => {
    if (!deps.db) {
      throw Errors.serviceUnavailable("Database is not configured");
    }
    return deps.db;
  };

  return router
    .openapi(serviceStatusRoute, (c) => {
      const response: ServiceStatus = { data: { service: "psyduck-api", status: "ok" } };
      return c.json(response, 200);
    })
    .openapi(getProfileRoute, async (c) => {
      const data = await getPublicProfile(requireDb());
      return c.json({ data }, 200);
    })
    .openapi(listExperiencesRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicExperiences(requireDb(), query);
      return c.json(result, 200);
    })
    .openapi(listSkillsRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicSkills(requireDb(), query);
      return c.json(result, 200);
    })
    .openapi(getSettingsRoute, async (c) => {
      const data = await getPublicSettings(requireDb());
      return c.json({ data }, 200);
    })
    .openapi(listProjectsRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicProjects(requireDb(), query);
      return c.json(result, 200);
    })
    .openapi(getProjectRoute, async (c) => {
      const { slug } = c.req.valid("param");
      const data = await getPublicProjectBySlug(requireDb(), slug);
      return c.json({ data }, 200);
    })
    .openapi(listPostsRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicPosts(requireDb(), query);
      return c.json(result, 200);
    })
    .openapi(getPostRoute, async (c) => {
      const { slug } = c.req.valid("param");
      const data = await getPublicPostBySlug(requireDb(), slug);
      return c.json({ data }, 200);
    })
    .openapi(getRelatedPostsRoute, async (c) => {
      const { slug } = c.req.valid("param");
      const { limit } = c.req.valid("query");
      const data = await getPublicRelatedPosts(requireDb(), slug, limit);
      return c.json({ data }, 200);
    })
    .openapi(listCategoriesRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicTaxonomies(requireDb(), "category", query);
      return c.json(result, 200);
    })
    .openapi(listTagsRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await listPublicTaxonomies(requireDb(), "tag", query);
      return c.json(result, 200);
    })
    .openapi(getSitemapRoute, async (c) => {
      const query = c.req.valid("query");
      const result = await getPublicSitemap(requireDb(), query);
      return c.json(result, 200);
    })
    .openapi(getPublicMediaRoute, async (c) => {
      const db = requireDb();
      if (!deps.storage) {
        throw Errors.serviceUnavailable("Media storage is not configured");
      }
      const { id, variant } = c.req.valid("param");
      const file = await readMediaBytes(db, deps.storage, id, variant, "public");

      const headers = new Headers({
        "Content-Type": file.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Request-Id": c.get("requestId"),
      });

      if (file.kind === "pdf") {
        headers.set("Content-Disposition", 'attachment; filename="document.pdf"');
        headers.set("Accept-Ranges", "bytes");
        headers.set("X-Robots-Tag", "noindex");

        const rangeHeader = c.req.header("range");
        if (rangeHeader) {
          const parsed = parseSingleByteRange(rangeHeader, file.sizeBytes);
          if (parsed === "invalid") {
            headers.set("Content-Range", `bytes */${file.sizeBytes}`);
            return new Response(null, { status: 416, headers });
          }
          const slice = file.buffer.subarray(parsed.start, parsed.end + 1);
          headers.set("Content-Range", `bytes ${parsed.start}-${parsed.end}/${file.sizeBytes}`);
          headers.set("Content-Length", String(slice.byteLength));
          return new Response(new Uint8Array(slice), { status: 206, headers });
        }
      }

      headers.set("Content-Length", String(file.sizeBytes));
      return new Response(new Uint8Array(file.buffer), { status: 200, headers });
    })
    .openapi(submitContactMessageRoute, async (c) => {
      const db = requireDb();
      if (!deps.rateLimiter) {
        throw Errors.serviceUnavailable("Rate limiter is not configured");
      }
      assertTrustedOrigin(c, deps.appOrigin, { requireOriginHeader: true });
      const contentType = c.req.header("content-type") ?? "";
      if (!contentType.toLowerCase().includes("application/json")) {
        throw Errors.unsupportedMediaType("Expected application/json request body");
      }

      const input = c.req.valid("json");
      const idempotencyKey = c.req.header("idempotency-key");
      const data = await submitPublicContactMessage(
        db,
        deps.rateLimiter,
        deps.rateLimitSecret,
        idempotencyKey,
        input,
        c,
      );
      return c.json({ data }, 202);
    });
}
