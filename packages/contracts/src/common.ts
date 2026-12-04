import { z } from "zod";

export const errorCodeSchema = z.enum([
  "BAD_REQUEST",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "VERSION_CONFLICT",
  "PRECONDITION_REQUIRED",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "VALIDATION_ERROR",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorDetailSchema = z.strictObject({
  path: z.string(),
  code: z.string(),
  message: z.string().optional(),
});

export type ErrorDetail = z.infer<typeof errorDetailSchema>;

export const apiErrorResponseSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
    details: z.array(errorDetailSchema).optional(),
    requestId: z.string(),
  }),
});

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

export const paginationSchema = z.strictObject({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(50),
  total: z.number().int().min(0),
});

export type Pagination = z.infer<typeof paginationSchema>;

export function dataEnvelope<T extends z.ZodType>(schema: T) {
  return z.strictObject({
    data: schema,
  });
}

export function paginatedEnvelope<T extends z.ZodType>(schema: T) {
  return z.strictObject({
    data: z.array(schema),
    pagination: paginationSchema,
  });
}

export const idSchema = z.uuid();
export const slugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase ASCII alphanumeric with single hyphens.",
  );
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const yearMonthSchema = z
  .string()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, "Expected YYYY-MM format.");

export const textSchema = (limit: number) => z.string().trim().min(1).max(limit);
export const nullableTextSchema = (limit: number) => textSchema(limit).nullable().optional();

function hasUnsafeHrefChar(href: string): boolean {
  for (let i = 0; i < href.length; i++) {
    const code = href.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

export const safeHrefSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((href) => {
    if (hasUnsafeHrefChar(href)) return false;
    if (href.startsWith("/") && !href.startsWith("//")) return true;
    if (!href.startsWith("https://") || !URL.canParse(href)) return false;
    const url = new URL(href);
    return !url.username && !url.password;
  }, "Expected an HTTPS URL or a site-relative path.");

export const linkSchema = z.strictObject({
  label: textSchema(100),
  url: safeHrefSchema,
});

export type LinkItem = z.infer<typeof linkSchema>;

export const scopeSchema = z.enum(["project", "post"]);
export type TaxonomyScope = z.infer<typeof scopeSchema>;

export const contentKindSchema = z.enum([
  "profile",
  "settings",
  "experience",
  "skill",
  "project",
  "post",
  "category",
  "tag",
]);
export type ContentKind = z.infer<typeof contentKindSchema>;

export const resourceRouteKinds = {
  experiences: "experience",
  skills: "skill",
  projects: "project",
  posts: "post",
  categories: "category",
  tags: "tag",
} as const;

export type ResourceRouteKey = keyof typeof resourceRouteKinds;
export const resourceRouteParamSchema = z.enum([
  "experiences",
  "skills",
  "projects",
  "posts",
  "categories",
  "tags",
]);

export const contentStatusSchema = z.enum(["draft", "published", "archived"]);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

export const indexPolicySchema = z.enum(["index", "noindex"]);
export type IndexPolicy = z.infer<typeof indexPolicySchema>;

export const mediaKindSchema = z.enum(["image", "pdf"]);
export type MediaKind = z.infer<typeof mediaKindSchema>;

export const mediaStateSchema = z.enum(["pending", "processing", "ready", "rejected", "deleted"]);
export type MediaState = z.infer<typeof mediaStateSchema>;

export const mediaVisibilitySchema = z.enum(["private", "public_eligible"]);
export type MediaVisibility = z.infer<typeof mediaVisibilitySchema>;

export const mediaPurposeSchema = z.enum([
  "cover",
  "gallery",
  "body",
  "og",
  "portrait",
  "resume_pdf",
]);
export type MediaPurpose = z.infer<typeof mediaPurposeSchema>;

export const mediaVariantSchema = z.enum(["original", "display", "thumbnail"]);
export type MediaVariant = z.infer<typeof mediaVariantSchema>;

export const adminRoleSchema = z.enum(["owner", "editor"]);
export type AdminRole = z.infer<typeof adminRoleSchema>;

export const adminStatusSchema = z.enum(["active", "disabled"]);
export type AdminStatus = z.infer<typeof adminStatusSchema>;

export const contactMessageStatusSchema = z.enum(["new", "read", "archived"]);
export type ContactMessageStatus = z.infer<typeof contactMessageStatusSchema>;

export const outboxEventTypeSchema = z.enum(["published", "archived", "removed"]);
export type OutboxEventType = z.infer<typeof outboxEventTypeSchema>;

export const outboxStatusSchema = z.enum(["pending", "leased", "delivered", "failed", "dead"]);
export type OutboxStatus = z.infer<typeof outboxStatusSchema>;

export const emptyObjectSchema = z.strictObject({});

export const pageQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});
export type PageQuery = z.infer<typeof pageQuerySchema>;

export const booleanQuerySchema = z.enum(["true", "false"]).transform((value) => value === "true");
