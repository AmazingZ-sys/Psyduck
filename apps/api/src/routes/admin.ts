import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  adminAuditLogSchema,
  adminContactMessageSchema,
  adminContentDetailSchema,
  adminContentListQuerySchema,
  adminContentSummarySchema,
  adminDashboardSchema,
  adminLifecycleResultSchema,
  adminMediaItemSchema,
  adminMemberItemSchema,
  adminMemberPatchSchema,
  adminPreviewSchema,
  adminSeoDetailSchema,
  adminSessionSchema,
  apiErrorResponseSchema,
  auditLogListQuerySchema,
  contactMessageListQuerySchema,
  contactMessagePatchSchema,
  contentCreateSchema,
  contentPatchSchema,
  dataEnvelope,
  emptyObjectSchema,
  idSchema,
  mediaFileQuerySchema,
  mediaListQuerySchema,
  mediaPatchSchema,
  mediaUploadInitResponseSchema,
  mediaUploadInitSchema,
  paginatedEnvelope,
  profilePatchSchema,
  publicationEventSchema,
  publishRequestSchema,
  resourceRouteKinds,
  resourceRouteParamSchema,
  seoPatchSchema,
  settingsPatchSchema,
} from "@psyduck/contracts";
import type { Database } from "@psyduck/database";
import type { AppBindings } from "../context.js";
import { Errors, openapiValidationHook } from "../lib/errors.js";
import { assertTrustedOrigin, formatEtag, parseIfMatchVersion } from "../lib/http.js";
import { createAdminAuthMiddleware, requireOwnerRole } from "../middleware/admin-auth.js";
import type { ApiRuntimeHandle } from "../runtime-handle.js";
import { unwrapRuntime } from "../runtime.js";
import {
  archiveAdminContent,
  createAdminContent,
  deleteAdminContent,
  getAdminContentDetail,
  getAdminContentSeo,
  getAdminPreview,
  listAdminContent,
  patchAdminContent,
  patchAdminContentSeo,
  patchAdminProfile,
  patchAdminSettings,
  publishAdminContent,
  restoreAdminContent,
} from "../services/content.js";
import {
  completeMediaUpload,
  deleteAdminMedia,
  getAdminMediaById,
  initMediaUpload,
  listAdminMedia,
  patchAdminMedia,
  readMediaBytes,
  receiveLocalUpload,
} from "../services/media.js";
import {
  deleteAdminContactMessage,
  getAdminContactMessage,
  getAdminDashboard,
  getPublicationEvent,
  listAdminAuditLogs,
  listAdminContactMessages,
  listAdminMembers,
  patchAdminContactMessage,
  patchAdminMember,
  retryPublicationEvent,
} from "../services/operations.js";
import type { StorageAdapter } from "../storage/adapter.js";

const cookieSecurity = [{ sessionCookie: [] }];

const ifMatchHeaderSchema = z.object({
  "if-match": z.string().optional(),
});

const commonErrorResponses = {
  400: {
    description: "Bad request",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  401: {
    description: "Unauthenticated",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  403: {
    description: "Forbidden",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  404: {
    description: "Not found",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  409: {
    description: "Conflict",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  412: {
    description: "Version conflict",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  422: {
    description: "Validation error",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  428: {
    description: "Precondition required",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  429: {
    description: "Rate limited",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
  503: {
    description: "Service unavailable",
    content: { "application/json": { schema: apiErrorResponseSchema } },
  },
} as const;

const seoResourceParamSchema = z.enum(["projects", "posts"]);

// Session & Dashboard
const getSessionRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/session",
  operationId: "getAdminSession",
  tags: ["Admin Session"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Active administrator session and role.",
      content: { "application/json": { schema: dataEnvelope(adminSessionSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

const getDashboardRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/dashboard",
  operationId: "getAdminDashboard",
  tags: ["Admin Dashboard"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Role-scoped dashboard summary.",
      content: { "application/json": { schema: dataEnvelope(adminDashboardSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

// Singleton: Profile
const getProfileAdminRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/profile",
  operationId: "getAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Profile draft and published detail.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchProfileAdminRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/profile",
  operationId: "patchAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: profilePatchSchema } } },
  },
  responses: {
    200: {
      description: "Updated profile draft.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const previewProfileAdminRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/profile/preview",
  operationId: "previewAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Profile draft preview.",
      content: { "application/json": { schema: dataEnvelope(adminPreviewSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const publishProfileAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/profile/publish",
  operationId: "publishAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: publishRequestSchema } } },
  },
  responses: {
    200: {
      description: "Published profile.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const archiveProfileAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/profile/archive",
  operationId: "archiveAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Archived profile.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

const restoreProfileAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/profile/restore",
  operationId: "restoreAdminProfile",
  tags: ["Admin Profile"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Restored profile to draft.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

// Singleton: Settings (owner only)
const getSettingsAdminRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/settings",
  operationId: "getAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Site settings draft and published detail.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchSettingsAdminRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/settings",
  operationId: "patchAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: settingsPatchSchema } } },
  },
  responses: {
    200: {
      description: "Updated site settings draft.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const previewSettingsAdminRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/settings/preview",
  operationId: "previewAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Settings draft preview.",
      content: { "application/json": { schema: dataEnvelope(adminPreviewSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

const publishSettingsAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/settings/publish",
  operationId: "publishAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: publishRequestSchema } } },
  },
  responses: {
    200: {
      description: "Published site settings.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const archiveSettingsAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/settings/archive",
  operationId: "archiveAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Archived site settings.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

const restoreSettingsAdminRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/settings/restore",
  operationId: "restoreAdminSettings",
  tags: ["Admin Settings"],
  security: cookieSecurity,
  request: {
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Restored site settings to draft.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

// Media routes
const listMediaRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/media",
  operationId: "listAdminMedia",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: { query: mediaListQuerySchema },
  responses: {
    200: {
      description: "Paginated media library.",
      content: { "application/json": { schema: paginatedEnvelope(adminMediaItemSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

const initMediaUploadRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/media/uploads",
  operationId: "initAdminMediaUpload",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: {
    body: { required: true, content: { "application/json": { schema: mediaUploadInitSchema } } },
  },
  responses: {
    201: {
      description: "Issued short-lived staging upload URL.",
      content: { "application/json": { schema: dataEnvelope(mediaUploadInitResponseSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    422: commonErrorResponses[422],
  },
});

const getMediaRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/media/{id}",
  operationId: "getAdminMedia",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: { params: z.strictObject({ id: idSchema }) },
  responses: {
    200: {
      description: "Media asset detail.",
      content: { "application/json": { schema: dataEnvelope(adminMediaItemSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchMediaRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/media/{id}",
  operationId: "patchAdminMedia",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: mediaPatchSchema } } },
  },
  responses: {
    200: {
      description: "Updated media asset metadata.",
      content: { "application/json": { schema: dataEnvelope(adminMediaItemSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const deleteMediaRoute = createRoute({
  method: "delete",
  path: "/api/v1/admin/media/{id}",
  operationId: "deleteAdminMedia",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
    headers: ifMatchHeaderSchema,
  },
  responses: {
    204: { description: "Unused media asset deleted." },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

const completeMediaUploadRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/media/{id}/complete",
  operationId: "completeAdminMediaUpload",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
  },
  responses: {
    200: {
      description: "Validated and finalized media asset.",
      content: { "application/json": { schema: dataEnvelope(adminMediaItemSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    413: {
      description: "Payload too large",
      content: { "application/json": { schema: apiErrorResponseSchema } },
    },
    415: {
      description: "Unsupported media type",
      content: { "application/json": { schema: apiErrorResponseSchema } },
    },
    422: commonErrorResponses[422],
  },
});

const getAdminMediaFileRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/media/{id}/file",
  operationId: "getAdminMediaFile",
  tags: ["Admin Media"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
    query: mediaFileQuerySchema,
  },
  responses: {
    200: { description: "Authenticated private/draft media stream." },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

// Contact Messages (owner only)
const listContactMessagesRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/contact-messages",
  operationId: "listAdminContactMessages",
  tags: ["Admin Contact Messages"],
  security: cookieSecurity,
  request: { query: contactMessageListQuerySchema },
  responses: {
    200: {
      description: "Paginated contact messages.",
      content: { "application/json": { schema: paginatedEnvelope(adminContactMessageSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

const getContactMessageRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/contact-messages/{id}",
  operationId: "getAdminContactMessage",
  tags: ["Admin Contact Messages"],
  security: cookieSecurity,
  request: { params: z.strictObject({ id: idSchema }) },
  responses: {
    200: {
      description: "Contact message detail.",
      content: { "application/json": { schema: dataEnvelope(adminContactMessageSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchContactMessageRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/contact-messages/{id}",
  operationId: "patchAdminContactMessage",
  tags: ["Admin Contact Messages"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: {
      required: true,
      content: { "application/json": { schema: contactMessagePatchSchema } },
    },
  },
  responses: {
    200: {
      description: "Updated contact message status.",
      content: { "application/json": { schema: dataEnvelope(adminContactMessageSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const deleteContactMessageRoute = createRoute({
  method: "delete",
  path: "/api/v1/admin/contact-messages/{id}",
  operationId: "deleteAdminContactMessage",
  tags: ["Admin Contact Messages"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ id: idSchema }),
    headers: ifMatchHeaderSchema,
  },
  responses: {
    204: { description: "Contact message deleted." },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

// Audit logs (owner only)
const listAuditLogsRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/audit-logs",
  operationId: "listAdminAuditLogs",
  tags: ["Admin Operations"],
  security: cookieSecurity,
  request: { query: auditLogListQuerySchema },
  responses: {
    200: {
      description: "Paginated audit logs.",
      content: { "application/json": { schema: paginatedEnvelope(adminAuditLogSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

// Administrators (owner only)
const listAdministratorsRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/administrators",
  operationId: "listAdminAdministrators",
  tags: ["Admin Operations"],
  security: cookieSecurity,
  responses: {
    200: {
      description: "Provisioned administrators.",
      content: { "application/json": { schema: dataEnvelope(z.array(adminMemberItemSchema)) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
  },
});

const patchAdministratorRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/administrators/{userId}",
  operationId: "patchAdminAdministrator",
  tags: ["Admin Operations"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ userId: z.string().min(1).max(128) }),
    body: { required: true, content: { "application/json": { schema: adminMemberPatchSchema } } },
  },
  responses: {
    200: {
      description: "Updated administrator role or status.",
      content: { "application/json": { schema: dataEnvelope(adminMemberItemSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    422: commonErrorResponses[422],
  },
});

// Publication events (owner only)
const getPublicationEventRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/publication-events/{id}",
  operationId: "getAdminPublicationEvent",
  tags: ["Admin Operations"],
  security: cookieSecurity,
  request: { params: z.strictObject({ id: idSchema }) },
  responses: {
    200: {
      description: "Outbox publication event status.",
      content: { "application/json": { schema: dataEnvelope(publicationEventSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const retryPublicationEventRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/publication-events/{id}/retry",
  operationId: "retryAdminPublicationEvent",
  tags: ["Admin Operations"],
  security: cookieSecurity,
  request: { params: z.strictObject({ id: idSchema }) },
  responses: {
    200: {
      description: "Re-queued undelivered publication event.",
      content: { "application/json": { schema: dataEnvelope(publicationEventSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
  },
});

// SEO routes for projects and posts
const getContentSeoRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/{seoResource}/{id}/seo",
  operationId: "getAdminContentSeo",
  tags: ["Admin SEO"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ seoResource: seoResourceParamSchema, id: idSchema }),
  },
  responses: {
    200: {
      description: "Current draft SEO fields.",
      content: { "application/json": { schema: dataEnvelope(adminSeoDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchContentSeoRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/{seoResource}/{id}/seo",
  operationId: "patchAdminContentSeo",
  tags: ["Admin SEO"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ seoResource: seoResourceParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: seoPatchSchema } } },
  },
  responses: {
    200: {
      description: "Updated draft SEO fields in a new revision.",
      content: { "application/json": { schema: dataEnvelope(adminSeoDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

// Generic content resources: experiences, skills, projects, posts, categories, tags
const listResourceRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/{resource}",
  operationId: "listAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema }),
    query: adminContentListQuerySchema,
  },
  responses: {
    200: {
      description: "Paginated admin content entries.",
      content: { "application/json": { schema: paginatedEnvelope(adminContentSummarySchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    422: commonErrorResponses[422],
  },
});

const createResourceRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/{resource}",
  operationId: "createAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema }),
    body: { required: true, content: { "application/json": { schema: contentCreateSchema } } },
  },
  responses: {
    201: {
      description: "Created draft content entry.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    409: commonErrorResponses[409],
    422: commonErrorResponses[422],
  },
});

const getResourceRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/{resource}/{id}",
  operationId: "getAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
  },
  responses: {
    200: {
      description: "Content entry detail with draft and published revisions.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const patchResourceRoute = createRoute({
  method: "patch",
  path: "/api/v1/admin/{resource}/{id}",
  operationId: "patchAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: contentPatchSchema } } },
  },
  responses: {
    200: {
      description: "Saved new draft revision.",
      content: { "application/json": { schema: dataEnvelope(adminContentDetailSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const deleteResourceRoute = createRoute({
  method: "delete",
  path: "/api/v1/admin/{resource}/{id}",
  operationId: "deleteAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
  },
  responses: {
    204: { description: "Soft-deleted draft or archived entry." },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

const previewResourceRoute = createRoute({
  method: "get",
  path: "/api/v1/admin/{resource}/{id}/preview",
  operationId: "previewAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
  },
  responses: {
    200: {
      description: "Authorized draft or published preview.",
      content: { "application/json": { schema: dataEnvelope(adminPreviewSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
  },
});

const publishResourceRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/{resource}/{id}/publish",
  operationId: "publishAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: publishRequestSchema } } },
  },
  responses: {
    200: {
      description: "Published draft revision and emitted outbox event.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    422: commonErrorResponses[422],
    428: commonErrorResponses[428],
  },
});

const archiveResourceRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/{resource}/{id}/archive",
  operationId: "archiveAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Archived published entry and emitted outbox event.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

const restoreResourceRoute = createRoute({
  method: "post",
  path: "/api/v1/admin/{resource}/{id}/restore",
  operationId: "restoreAdminContentResource",
  tags: ["Admin Content"],
  security: cookieSecurity,
  request: {
    params: z.strictObject({ resource: resourceRouteParamSchema, id: idSchema }),
    headers: ifMatchHeaderSchema,
    body: { required: true, content: { "application/json": { schema: emptyObjectSchema } } },
  },
  responses: {
    200: {
      description: "Restored archived entry back to draft.",
      content: { "application/json": { schema: dataEnvelope(adminLifecycleResultSchema) } },
    },
    401: commonErrorResponses[401],
    403: commonErrorResponses[403],
    404: commonErrorResponses[404],
    409: commonErrorResponses[409],
    412: commonErrorResponses[412],
    428: commonErrorResponses[428],
  },
});

export function createAdminRoutes(handle: ApiRuntimeHandle) {
  const deps = unwrapRuntime(handle);
  const router = new OpenAPIHono<AppBindings>({ defaultHook: openapiValidationHook });

  router.openAPIRegistry.registerComponent("securitySchemes", "sessionCookie", {
    type: "apiKey",
    in: "cookie",
    name: "better-auth.session_token",
    description: "Better Auth HttpOnly session cookie",
  });

  // Local file upload receiver (dev & test only; authenticated via signed short-lived token)
  if (!deps.isProduction && deps.storage?.driver === "local") {
    const localStorage = deps.storage;
    router.put("/api/v1/admin/media/uploads/:token", async (c) => {
      assertTrustedOrigin(c, deps.appOrigin);
      const token = c.req.param("token");
      const rawBuffer = Buffer.from(await c.req.arrayBuffer());
      await receiveLocalUpload(localStorage, token, rawBuffer);
      c.header("Cache-Control", "private, no-store");
      return c.body(null, 204);
    });
  }

  // All remaining /api/v1/admin/* endpoints require Better Auth session + active admin_members row
  router.use("/api/v1/admin/*", async (c, next) => {
    if (!deps.db || !deps.auth || !deps.rateLimiter) {
      throw Errors.serviceUnavailable("Admin API requires PostgreSQL and Better Auth");
    }
    const middleware = createAdminAuthMiddleware({
      auth: deps.auth,
      db: deps.db,
      appOrigin: deps.appOrigin,
      rateLimiter: deps.rateLimiter,
    });
    return middleware(c, next);
  });

  // Owner-only middleware guards
  const ownerOnly = requireOwnerRole();
  router.use("/api/v1/admin/openapi.json", ownerOnly);
  router.use("/api/v1/admin/settings", ownerOnly);
  router.use("/api/v1/admin/settings/*", ownerOnly);
  router.use("/api/v1/admin/profile/publish", ownerOnly);
  router.use("/api/v1/admin/profile/archive", ownerOnly);
  router.use("/api/v1/admin/profile/restore", ownerOnly);
  router.use("/api/v1/admin/contact-messages", ownerOnly);
  router.use("/api/v1/admin/contact-messages/*", ownerOnly);
  router.use("/api/v1/admin/audit-logs", ownerOnly);
  router.use("/api/v1/admin/administrators", ownerOnly);
  router.use("/api/v1/admin/administrators/*", ownerOnly);
  router.use("/api/v1/admin/publication-events/*", ownerOnly);

  const requireDb = (): Database => {
    if (!deps.db) throw Errors.serviceUnavailable();
    return deps.db;
  };
  const requireStorage = (): StorageAdapter => {
    if (!deps.storage) throw Errors.serviceUnavailable();
    return deps.storage;
  };

  // Owner-only Admin OpenAPI 3.1 contract
  router.get("/api/v1/admin/openapi.json", (c) => {
    const doc = router.getOpenAPI31Document({
      openapi: "3.1.0",
      info: { title: "Psyduck Admin API", version: "1.0.0" },
    });
    return c.json(doc as unknown as Record<string, unknown>, 200);
  });

  return (
    router
      .openapi(getSessionRoute, (c) => {
        const actor = c.get("adminActor")!;
        return c.json(
          {
            data: {
              user: {
                id: actor.userId,
                email: actor.email,
                name: actor.name,
                role: actor.role,
                status: actor.status,
              },
              session: {
                id: actor.sessionId,
                expiresAt: actor.sessionExpiresAt,
              },
            },
          },
          200,
        );
      })
      .openapi(getDashboardRoute, async (c) => {
        const data = await getAdminDashboard(requireDb(), c.get("adminActor")!);
        return c.json({ data }, 200);
      })
      // Profile singleton
      .openapi(getProfileAdminRoute, async (c) => {
        const data = await getAdminContentDetail(requireDb(), "profile", "singleton");
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(patchProfileAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await patchAdminProfile(
          requireDb(),
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(previewProfileAdminRoute, async (c) => {
        const data = await getAdminPreview(requireDb(), "profile", "singleton");
        return c.json({ data }, 200);
      })
      .openapi(publishProfileAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await publishAdminContent(
          requireDb(),
          "profile",
          "singleton",
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(archiveProfileAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await archiveAdminContent(
          requireDb(),
          "profile",
          "singleton",
          c.get("adminActor")!,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(restoreProfileAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await restoreAdminContent(
          requireDb(),
          "profile",
          "singleton",
          c.get("adminActor")!,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      // Settings singleton
      .openapi(getSettingsAdminRoute, async (c) => {
        const data = await getAdminContentDetail(requireDb(), "settings", "singleton");
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(patchSettingsAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await patchAdminSettings(
          requireDb(),
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(previewSettingsAdminRoute, async (c) => {
        const data = await getAdminPreview(requireDb(), "settings", "singleton");
        return c.json({ data }, 200);
      })
      .openapi(publishSettingsAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await publishAdminContent(
          requireDb(),
          "settings",
          "singleton",
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(archiveSettingsAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await archiveAdminContent(
          requireDb(),
          "settings",
          "singleton",
          c.get("adminActor")!,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(restoreSettingsAdminRoute, async (c) => {
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await restoreAdminContent(
          requireDb(),
          "settings",
          "singleton",
          c.get("adminActor")!,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      // Media
      .openapi(listMediaRoute, async (c) => {
        const result = await listAdminMedia(requireDb(), c.req.valid("query"));
        return c.json(result, 200);
      })
      .openapi(initMediaUploadRoute, async (c) => {
        const data = await initMediaUpload(
          requireDb(),
          requireStorage(),
          c.get("adminActor")!,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("Location", `/api/v1/admin/media/${data.mediaId}`);
        return c.json({ data }, 201);
      })
      .openapi(getMediaRoute, async (c) => {
        const { id } = c.req.valid("param");
        const data = await getAdminMediaById(requireDb(), id);
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(patchMediaRoute, async (c) => {
        const { id } = c.req.valid("param");
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await patchAdminMedia(
          requireDb(),
          c.get("adminActor")!,
          id,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(deleteMediaRoute, async (c) => {
        const actor = c.get("adminActor")!;
        if (actor.role !== "owner") {
          throw Errors.forbidden("Only owners can delete media assets", "auth.owner_required");
        }
        const { id } = c.req.valid("param");
        const version = parseIfMatchVersion(c.req.header("if-match"));
        await deleteAdminMedia(
          requireDb(),
          requireStorage(),
          actor,
          id,
          version,
          c.get("requestId"),
        );
        return c.body(null, 204);
      })
      .openapi(completeMediaUploadRoute, async (c) => {
        const { id } = c.req.valid("param");
        const data = await completeMediaUpload(
          requireDb(),
          requireStorage(),
          c.get("adminActor")!,
          id,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(getAdminMediaFileRoute, async (c) => {
        const { id } = c.req.valid("param");
        const { variant } = c.req.valid("query");
        const file = await readMediaBytes(requireDb(), requireStorage(), id, variant, "admin");
        const headers = new Headers({
          "Content-Type": file.mimeType,
          "Content-Length": String(file.sizeBytes),
          "Cache-Control": "private, no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "X-Content-Type-Options": "nosniff",
          "X-Request-Id": c.get("requestId"),
        });
        if (file.kind === "pdf") {
          headers.set("Content-Disposition", 'attachment; filename="document.pdf"');
        }
        return new Response(new Uint8Array(file.buffer), { status: 200, headers });
      })
      // Contact messages
      .openapi(listContactMessagesRoute, async (c) => {
        const result = await listAdminContactMessages(requireDb(), c.req.valid("query"));
        return c.json(result, 200);
      })
      .openapi(getContactMessageRoute, async (c) => {
        const { id } = c.req.valid("param");
        const data = await getAdminContactMessage(
          requireDb(),
          c.get("adminActor")!,
          id,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(patchContactMessageRoute, async (c) => {
        const { id } = c.req.valid("param");
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await patchAdminContactMessage(
          requireDb(),
          c.get("adminActor")!,
          id,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(deleteContactMessageRoute, async (c) => {
        const { id } = c.req.valid("param");
        const version = parseIfMatchVersion(c.req.header("if-match"));
        await deleteAdminContactMessage(
          requireDb(),
          c.get("adminActor")!,
          id,
          version,
          c.get("requestId"),
        );
        return c.body(null, 204);
      })
      // Audit logs
      .openapi(listAuditLogsRoute, async (c) => {
        const result = await listAdminAuditLogs(requireDb(), c.req.valid("query"));
        return c.json(result, 200);
      })
      // Administrators
      .openapi(listAdministratorsRoute, async (c) => {
        const data = await listAdminMembers(requireDb());
        return c.json({ data }, 200);
      })
      .openapi(patchAdministratorRoute, async (c) => {
        const { userId } = c.req.valid("param");
        const data = await patchAdminMember(
          requireDb(),
          c.get("adminActor")!,
          userId,
          c.req.valid("json"),
          c.get("requestId"),
        );
        return c.json({ data }, 200);
      })
      // Publication events
      .openapi(getPublicationEventRoute, async (c) => {
        const { id } = c.req.valid("param");
        const data = await getPublicationEvent(requireDb(), id);
        return c.json({ data }, 200);
      })
      .openapi(retryPublicationEventRoute, async (c) => {
        const { id } = c.req.valid("param");
        const data = await retryPublicationEvent(
          requireDb(),
          c.get("adminActor")!,
          id,
          c.get("requestId"),
        );
        return c.json({ data }, 200);
      })
      // SEO for projects and posts
      .openapi(getContentSeoRoute, async (c) => {
        const { seoResource, id } = c.req.valid("param");
        const kind = seoResource === "projects" ? "project" : "post";
        const result = await getAdminContentSeo(requireDb(), kind, id);
        c.header("ETag", formatEtag(result.version));
        return c.json({ data: result.data }, 200);
      })
      .openapi(patchContentSeoRoute, async (c) => {
        const { seoResource, id } = c.req.valid("param");
        const kind = seoResource === "projects" ? "project" : "post";
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const result = await patchAdminContentSeo(
          requireDb(),
          kind,
          id,
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(result.version));
        return c.json({ data: result.data }, 200);
      })
      // Generic content resources
      .openapi(listResourceRoute, async (c) => {
        const { resource } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const result = await listAdminContent(requireDb(), kind, c.req.valid("query"));
        return c.json(result, 200);
      })
      .openapi(createResourceRoute, async (c) => {
        const { resource } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const data = await createAdminContent(
          requireDb(),
          kind,
          c.get("adminActor")!,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("Location", `/api/v1/admin/${resource}/${data.id}`);
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 201);
      })
      .openapi(getResourceRoute, async (c) => {
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const data = await getAdminContentDetail(requireDb(), kind, id);
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(patchResourceRoute, async (c) => {
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await patchAdminContent(
          requireDb(),
          kind,
          id,
          c.get("adminActor")!,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(deleteResourceRoute, async (c) => {
        const actor = c.get("adminActor")!;
        if (actor.role !== "owner") {
          throw Errors.forbidden("Only owners can delete content entries", "auth.owner_required");
        }
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const version = parseIfMatchVersion(c.req.header("if-match"));
        await deleteAdminContent(requireDb(), kind, id, actor, version, c.get("requestId"));
        return c.body(null, 204);
      })
      .openapi(previewResourceRoute, async (c) => {
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const data = await getAdminPreview(requireDb(), kind, id);
        return c.json({ data }, 200);
      })
      .openapi(publishResourceRoute, async (c) => {
        const actor = c.get("adminActor")!;
        if (actor.role !== "owner") {
          throw Errors.forbidden("Only owners can publish content entries", "auth.owner_required");
        }
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await publishAdminContent(
          requireDb(),
          kind,
          id,
          actor,
          version,
          c.req.valid("json"),
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(archiveResourceRoute, async (c) => {
        const actor = c.get("adminActor")!;
        if (actor.role !== "owner") {
          throw Errors.forbidden("Only owners can archive content entries", "auth.owner_required");
        }
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await archiveAdminContent(
          requireDb(),
          kind,
          id,
          actor,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
      .openapi(restoreResourceRoute, async (c) => {
        const actor = c.get("adminActor")!;
        if (actor.role !== "owner") {
          throw Errors.forbidden("Only owners can restore content entries", "auth.owner_required");
        }
        const { resource, id } = c.req.valid("param");
        const kind = resourceRouteKinds[resource];
        const version = parseIfMatchVersion(c.req.header("if-match"));
        const data = await restoreAdminContent(
          requireDb(),
          kind,
          id,
          actor,
          version,
          c.get("requestId"),
        );
        c.header("ETag", formatEtag(data.version));
        return c.json({ data }, 200);
      })
  );
}
