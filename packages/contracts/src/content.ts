import { z } from "zod";
import {
  booleanQuerySchema,
  contentKindSchema,
  contentStatusSchema,
  idSchema,
  indexPolicySchema,
  isoDateTimeSchema,
  linkSchema,
  mediaKindSchema,
  mediaPurposeSchema,
  mediaVariantSchema,
  nullableTextSchema,
  outboxStatusSchema,
  pageQuerySchema,
  safeHrefSchema,
  scopeSchema,
  slugSchema,
  textSchema,
  yearMonthSchema,
} from "./common.js";

const linesSchema = (limit: number) => z.array(textSchema(limit)).max(30);
const linksSchema = z.array(linkSchema).max(20);

export const navigationPathSchema = z.enum([
  "/",
  "/about",
  "/projects",
  "/blog",
  "/resume",
  "/contact",
]);

export const navigationItemSchema = z.strictObject({
  path: navigationPathSchema,
  label: textSchema(60),
});

export const profilePayloadSchema = z.strictObject({
  displayName: textSchema(100),
  headline: textSchema(160),
  bio: nullableTextSchema(12_000),
  locationLabel: nullableTextSchema(120),
  publicEmail: z.email().max(254).nullable().optional(),
  links: linksSchema.optional(),
});

export const settingsPayloadSchema = z.strictObject({
  siteName: textSchema(100),
  siteDescription: textSchema(320),
  defaultOgMediaId: idSchema.nullable().optional(),
  contactFormEnabled: z.boolean().optional(),
  publicLinks: linksSchema.optional(),
  navigation: z
    .array(navigationItemSchema)
    .max(6)
    .refine(
      (items) => new Set(items.map((item) => item.path)).size === items.length,
      "Navigation paths must be unique.",
    )
    .optional(),
  siteIndexable: z.boolean().optional(),
});

export const experiencePayloadSchema = z
  .strictObject({
    organizationName: textSchema(120),
    jobTitle: textSchema(120),
    startDate: yearMonthSchema,
    endDate: yearMonthSchema.nullable().optional(),
    highlights: linesSchema(500).optional(),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    path: ["endDate"],
    message: "endDate must be greater than or equal to startDate.",
  });

export const skillPayloadSchema = z.strictObject({
  name: textSchema(100),
  group: textSchema(100),
  description: nullableTextSchema(2_000),
});

export const projectVideoSchema = z.strictObject({
  title: textSchema(120),
  url: safeHrefSchema,
  posterMediaId: idSchema.nullable().optional(),
  caption: nullableTextSchema(240),
});
export type ProjectVideo = z.infer<typeof projectVideoSchema>;

export const projectPayloadSchema = z.strictObject({
  role: textSchema(140),
  period: nullableTextSchema(100),
  stack: z.array(textSchema(60)).max(30).optional(),
  context: textSchema(8_000),
  responsibilities: linesSchema(1_200).optional(),
  architecture: nullableTextSchema(8_000),
  challenges: linesSchema(1_200).optional(),
  outcomes: linesSchema(1_200).optional(),
  links: linksSchema.optional(),
  videos: z.array(projectVideoSchema).max(10).optional(),
});

export const postPayloadSchema = z.strictObject({
  readingMinutes: z.number().int().min(1).max(600).optional(),
});

export const taxonomyPayloadSchema = z.strictObject({
  label: textSchema(100),
  description: nullableTextSchema(500),
});

export const payloadSchemas = {
  profile: profilePayloadSchema,
  settings: settingsPayloadSchema,
  experience: experiencePayloadSchema,
  skill: skillPayloadSchema,
  project: projectPayloadSchema,
  post: postPayloadSchema,
  category: taxonomyPayloadSchema,
  tag: taxonomyPayloadSchema,
} as const;

const imageAttributesSchema = z.strictObject({
  mediaId: idSchema,
  alt: z.string().max(240).optional(),
  title: z.string().max(160).optional(),
});
const headingAttributesSchema = z.strictObject({
  level: z.number().int().min(2).max(6),
});
const listAttributesSchema = z.strictObject({
  start: z.number().int().min(1).max(9_999).optional(),
});
const codeAttributesSchema = z.strictObject({
  language: z
    .string()
    .max(40)
    .regex(/^[a-zA-Z0-9_+-]*$/)
    .nullable()
    .optional(),
});
const markSchema = z.union([
  z.strictObject({ type: z.enum(["bold", "italic", "strike", "code", "underline"]) }),
  z.strictObject({ type: z.literal("link"), attrs: z.strictObject({ href: safeHrefSchema }) }),
]);
const tiptapNodeSchema = z.strictObject({
  type: z.enum([
    "doc",
    "paragraph",
    "heading",
    "text",
    "bulletList",
    "orderedList",
    "listItem",
    "blockquote",
    "codeBlock",
    "hardBreak",
    "horizontalRule",
    "image",
  ]),
  attrs: z.record(z.string(), z.unknown()).optional(),
  content: z.array(z.unknown()).max(400).optional(),
  marks: z.array(markSchema).max(6).optional(),
  text: z.string().min(1).max(20_000).optional(),
});

type NodeKind = z.infer<typeof tiptapNodeSchema>["type"];
const blockNodeKinds: NodeKind[] = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "image",
];
const allowedNodeChildren: Partial<Record<NodeKind, NodeKind[]>> = {
  doc: blockNodeKinds,
  blockquote: blockNodeKinds,
  paragraph: ["text", "hardBreak"],
  heading: ["text", "hardBreak"],
  bulletList: ["listItem"],
  orderedList: ["listItem"],
  listItem: ["paragraph", "bulletList", "orderedList"],
  codeBlock: ["text"],
};
const nodeAttributeSchemas: Partial<Record<NodeKind, z.ZodType>> = {
  heading: headingAttributesSchema,
  orderedList: listAttributesSchema,
  codeBlock: codeAttributesSchema,
  image: imageAttributesSchema,
};

export type HeadingItem = {
  id: string;
  level: number;
  text: string;
};

export type InspectedBody = {
  images: string[];
  characters: number;
  words: number;
  readingMinutes: number;
  headings: HeadingItem[];
};

function slugifyHeading(value: string, seen: Map<string, number>): string {
  const base =
    value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 64) || "section";
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function collectNodeText(node: { type: string; text?: string; content?: unknown[] }): string {
  if (node.type === "text" && typeof node.text === "string") {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return "";
  }
  return node.content
    .map((child) =>
      child && typeof child === "object"
        ? collectNodeText(child as { type: string; text?: string; content?: unknown[] })
        : "",
    )
    .join("");
}

export function inspectBody(body: Record<string, unknown>): InspectedBody | null {
  const pending: { value: unknown; depth: number; allowed: NodeKind[]; code?: boolean }[] = [
    { value: body, depth: 0, allowed: ["doc"] },
  ];
  const images: string[] = [];
  const headings: HeadingItem[] = [];
  const headingSlugs = new Map<string, number>();
  let characters = 0;
  let words = 0;
  let nodes = 0;

  while (pending.length > 0) {
    const frame = pending.pop()!;
    if (++nodes > 1_500 || frame.depth > 20) return null;
    const parsed = tiptapNodeSchema.safeParse(frame.value);
    if (!parsed.success) return null;
    const node = parsed.data;
    if (!frame.allowed.includes(node.type)) return null;

    const attributeSchema = nodeAttributeSchemas[node.type];
    const attrs = attributeSchema?.safeParse(node.attrs ?? {});
    if (attrs?.success === false || (!attributeSchema && node.attrs)) return null;

    if (node.type === "text") {
      if (!node.text || node.content || (frame.code && node.marks?.length)) return null;
      characters += node.text.length;
      if (characters > 60_000) return null;
      const cjkCount = (
        node.text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []
      ).length;
      const latinWords = node.text
        .replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      words += cjkCount + latinWords;
    } else if (node.text || node.marks) {
      return null;
    }

    if (node.type === "image") {
      images.push(imageAttributesSchema.parse(node.attrs).mediaId);
    }

    if (node.type === "heading") {
      const level = headingAttributesSchema.parse(node.attrs).level;
      const headingText = collectNodeText(node).trim();
      if (headingText) {
        headings.push({
          id: slugifyHeading(headingText, headingSlugs),
          level,
          text: headingText,
        });
      }
    }

    const allowed = allowedNodeChildren[node.type];
    if (node.content?.length && !allowed) return null;
    if (allowed) {
      for (let i = (node.content?.length ?? 0) - 1; i >= 0; i--) {
        pending.push({
          value: node.content![i],
          depth: frame.depth + 1,
          allowed,
          code: node.type === "codeBlock",
        });
      }
    }
  }

  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  return {
    images: [...new Set(images)],
    characters,
    words,
    readingMinutes,
    headings,
  };
}

export const tiptapBodySchema = z
  .record(z.string(), z.unknown())
  .refine((body) => inspectBody(body) !== null, "Invalid supported rich-text document.");

export const mediaReferenceSchema = z.strictObject({
  mediaId: idSchema,
  purpose: mediaPurposeSchema,
  position: z.number().int().min(0).max(999).optional(),
  altOverride: nullableTextSchema(240),
});
export type MediaReference = z.infer<typeof mediaReferenceSchema>;

export const contentCreateSchema = z.strictObject({
  slug: slugSchema,
  title: textSchema(180),
  summary: nullableTextSchema(2_000),
  payload: z.record(z.string(), z.unknown()),
  body: tiptapBodySchema.nullable().optional(),
  taxonomyIds: z.array(idSchema).max(40).optional(),
  media: z.array(mediaReferenceSchema).max(80).optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  featured: z.boolean().optional(),
  scope: scopeSchema.optional(),
  authorEntryId: idSchema.nullable().optional(),
});
export type ContentCreateInput = z.infer<typeof contentCreateSchema>;

export const contentPatchSchema = contentCreateSchema.omit({ scope: true }).partial();
export type ContentPatchInput = z.infer<typeof contentPatchSchema>;

export const profilePatchSchema = profilePayloadSchema.partial().extend({
  title: textSchema(180).optional(),
  summary: nullableTextSchema(2_000),
  body: tiptapBodySchema.nullable().optional(),
  media: z.array(mediaReferenceSchema).max(10).optional(),
});
export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;

export const settingsPatchSchema = settingsPayloadSchema.partial();
export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;

export const seoPatchSchema = z.strictObject({
  metaTitle: nullableTextSchema(180),
  metaDescription: nullableTextSchema(320),
  ogMediaId: idSchema.nullable().optional(),
  indexPolicy: indexPolicySchema.nullable().optional(),
});
export type SeoPatchInput = z.infer<typeof seoPatchSchema>;

export const publishRequestSchema = z.strictObject({
  reviewConfirmed: z.literal(true),
  reviewRef: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .optional(),
});
export type PublishRequestInput = z.infer<typeof publishRequestSchema>;

export const adminContentListQuerySchema = pageQuerySchema.extend({
  q: textSchema(120).optional(),
  sort: z
    .enum(["slug", "title", "status", "updatedAt", "createdAt", "sortOrder"])
    .default("updatedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  status: contentStatusSchema.optional(),
  hasDraftChanges: booleanQuerySchema.optional(),
  scope: scopeSchema.optional(),
});
export type AdminContentListQuery = z.infer<typeof adminContentListQuerySchema>;

export const publicSkillsQuerySchema = pageQuerySchema.extend({
  group: textSchema(100).optional(),
});
export const publicProjectsQuerySchema = pageQuerySchema.extend({
  category: slugSchema.optional(),
  featured: booleanQuerySchema.optional(),
});
export const publicPostsQuerySchema = publicProjectsQuerySchema.extend({
  tag: slugSchema.optional(),
});
export const publicTaxonomyQuerySchema = pageQuerySchema.extend({
  scope: scopeSchema,
});
export const publicRelatedPostsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(6).default(3),
});
export const publicSitemapQuerySchema = z.strictObject({
  cursor: z
    .string()
    .min(1)
    .max(256)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// Public DTOs (strictly projecting only approved public fields)
export const publicMediaRefSchema = z.strictObject({
  id: idSchema,
  kind: mediaKindSchema,
  mimeType: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  altText: z.string().nullable(),
  variants: z.array(mediaVariantSchema),
  url: z.string(),
});

export const publicSeoSchema = z.strictObject({
  metaTitle: z.string(),
  metaDescription: z.string().nullable(),
  ogImage: publicMediaRefSchema.nullable(),
  indexPolicy: indexPolicySchema,
});

export const publicTaxonomySchema = z.strictObject({
  slug: slugSchema,
  label: z.string(),
  description: z.string().nullable(),
  scope: scopeSchema,
});

export const publicHeadingSchema = z.strictObject({
  id: z.string(),
  level: z.number().int().min(2).max(6),
  text: z.string(),
});

export const publicProfileSchema = z.strictObject({
  displayName: z.string(),
  headline: z.string(),
  bio: z.string().nullable(),
  locationLabel: z.string().nullable(),
  publicEmail: z.string().nullable(),
  links: z.array(linkSchema),
  portrait: publicMediaRefSchema.nullable(),
  resumePdf: publicMediaRefSchema.nullable(),
  updatedAt: isoDateTimeSchema,
});

export const publicExperienceSchema = z.strictObject({
  slug: slugSchema,
  organizationName: z.string(),
  jobTitle: z.string(),
  startDate: yearMonthSchema,
  endDate: yearMonthSchema.nullable(),
  highlights: z.array(z.string()),
  sortOrder: z.number().int(),
});

export const publicSkillSchema = z.strictObject({
  slug: slugSchema,
  name: z.string(),
  group: z.string(),
  description: z.string().nullable(),
  sortOrder: z.number().int(),
});

export const publicSettingsSchema = z.strictObject({
  siteName: z.string(),
  siteDescription: z.string(),
  defaultOgMedia: publicMediaRefSchema.nullable(),
  contactFormEnabled: z.boolean(),
  publicLinks: z.array(linkSchema),
  navigation: z.array(navigationItemSchema),
  siteIndexable: z.boolean(),
});

export const publicProjectListItemSchema = z.strictObject({
  slug: slugSchema,
  title: z.string(),
  summary: z.string().nullable(),
  role: z.string(),
  period: z.string().nullable(),
  stack: z.array(z.string()),
  featured: z.boolean(),
  cover: publicMediaRefSchema.nullable(),
  categories: z.array(publicTaxonomySchema),
  tags: z.array(publicTaxonomySchema),
  publishedAt: isoDateTimeSchema,
});

export const publicProjectDetailSchema = publicProjectListItemSchema.extend({
  context: z.string(),
  responsibilities: z.array(z.string()),
  architecture: z.string().nullable(),
  challenges: z.array(z.string()),
  outcomes: z.array(z.string()),
  links: z.array(linkSchema),
  videos: z.array(projectVideoSchema),
  body: z.record(z.string(), z.unknown()).nullable(),
  gallery: z.array(publicMediaRefSchema),
  seo: publicSeoSchema,
  updatedAt: isoDateTimeSchema,
});

export const publicAuthorSummarySchema = z.strictObject({
  displayName: z.string(),
  headline: z.string(),
  portrait: publicMediaRefSchema.nullable(),
});

export const publicPostListItemSchema = z.strictObject({
  slug: slugSchema,
  title: z.string(),
  summary: z.string().nullable(),
  featured: z.boolean(),
  readingMinutes: z.number().int().min(1),
  cover: publicMediaRefSchema.nullable(),
  categories: z.array(publicTaxonomySchema),
  tags: z.array(publicTaxonomySchema),
  author: publicAuthorSummarySchema.nullable(),
  publishedAt: isoDateTimeSchema,
});

export const publicPostDetailSchema = publicPostListItemSchema.extend({
  body: z.record(z.string(), z.unknown()).nullable(),
  headings: z.array(publicHeadingSchema),
  seo: publicSeoSchema,
  updatedAt: isoDateTimeSchema,
});

export const publicSitemapItemSchema = z.strictObject({
  kind: z.enum(["project", "post"]),
  slug: slugSchema,
  lastModified: isoDateTimeSchema,
});

export const publicSitemapResponseSchema = z.strictObject({
  data: z.array(publicSitemapItemSchema),
  nextCursor: z.string().nullable(),
});

// Admin Content DTOs
export const adminContentSummarySchema = z.strictObject({
  id: idSchema,
  kind: contentKindSchema,
  scope: z.string(),
  slug: slugSchema,
  title: z.string(),
  status: contentStatusSchema,
  version: z.number().int().min(1),
  hasDraftChanges: z.boolean(),
  sortOrder: z.number().int(),
  featured: z.boolean(),
  firstPublishedAt: isoDateTimeSchema.nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  updatedAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
});

export const adminSeoDetailSchema = z.strictObject({
  metaTitle: z.string().nullable(),
  metaDescription: z.string().nullable(),
  ogMediaId: idSchema.nullable(),
  indexPolicy: indexPolicySchema.nullable(),
});

export const adminRevisionMediaSchema = z.strictObject({
  mediaId: idSchema,
  purpose: mediaPurposeSchema,
  position: z.number().int(),
  altOverride: z.string().nullable(),
  kind: mediaKindSchema,
  mimeType: z.string(),
  state: z.string(),
  visibility: z.string(),
  altText: z.string().nullable(),
});

export const adminRevisionTaxonomySchema = z.strictObject({
  id: idSchema,
  kind: z.enum(["category", "tag"]),
  scope: scopeSchema,
  slug: slugSchema,
  label: z.string(),
});

export const adminRevisionDetailSchema = z.strictObject({
  id: idSchema,
  revisionNumber: z.number().int().min(1),
  schemaVersion: z.number().int().min(1),
  title: z.string(),
  summary: z.string().nullable(),
  body: z.record(z.string(), z.unknown()).nullable(),
  payload: z.record(z.string(), z.unknown()),
  sortOrder: z.number().int(),
  featured: z.boolean(),
  authorEntryId: idSchema.nullable(),
  seo: adminSeoDetailSchema,
  taxonomies: z.array(adminRevisionTaxonomySchema),
  media: z.array(adminRevisionMediaSchema),
  createdBy: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});

export const adminContentDetailSchema = adminContentSummarySchema.extend({
  draftRevisionId: idSchema.nullable(),
  publishedRevisionId: idSchema.nullable(),
  draft: adminRevisionDetailSchema.nullable(),
  published: adminRevisionDetailSchema.nullable(),
});

export const adminPreviewSchema = z.strictObject({
  entryId: idSchema,
  kind: contentKindSchema,
  slug: slugSchema,
  status: contentStatusSchema,
  version: z.number().int().min(1),
  source: z.enum(["draft", "published"]),
  revision: adminRevisionDetailSchema,
});

export const adminLifecycleResultSchema = z.strictObject({
  id: idSchema,
  kind: contentKindSchema,
  slug: slugSchema,
  status: contentStatusSchema,
  version: z.number().int().min(1),
  hasDraftChanges: z.boolean(),
  publishedRevisionId: idSchema.nullable(),
  eventId: idSchema.nullable(),
  syncStatus: outboxStatusSchema.nullable(),
});
