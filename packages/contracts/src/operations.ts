import { z } from "zod";
import {
  adminRoleSchema,
  adminStatusSchema,
  contactMessageStatusSchema,
  idSchema,
  isoDateTimeSchema,
  mediaKindSchema,
  mediaStateSchema,
  mediaVariantSchema,
  mediaVisibilitySchema,
  outboxEventTypeSchema,
  outboxStatusSchema,
  pageQuerySchema,
  textSchema,
} from "./common.js";

// Health & Service Status
export const serviceStatusSchema = z.strictObject({
  data: z.strictObject({
    service: z.literal("psyduck-api"),
    status: z.literal("ok"),
  }),
});
export type ServiceStatus = z.infer<typeof serviceStatusSchema>;

export const healthzResponseSchema = z.strictObject({
  status: z.literal("ok"),
});

export const readyzResponseSchema = z.strictObject({
  status: z.enum(["ready", "unavailable"]),
  database: z.enum(["disabled", "connected", "unreachable"]),
});

// Media Contracts
export const allowedImageMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const allowedPdfMimeTypes = ["application/pdf"] as const;
export const allowedMediaMimeTypes = [...allowedImageMimeTypes, ...allowedPdfMimeTypes] as const;

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024; // 15 MiB

export const mediaUploadInitSchema = z
  .strictObject({
    kind: mediaKindSchema,
    mimeType: z.enum(allowedMediaMimeTypes),
    sizeBytes: z.number().int().min(1).max(MAX_PDF_SIZE_BYTES),
  })
  .superRefine((data, ctx) => {
    if (data.kind === "image") {
      if (!(allowedImageMimeTypes as readonly string[]).includes(data.mimeType)) {
        ctx.addIssue({
          code: "custom",
          path: ["mimeType"],
          message: "Images must use image/jpeg, image/png, or image/webp.",
        });
      }
      if (data.sizeBytes > MAX_IMAGE_SIZE_BYTES) {
        ctx.addIssue({
          code: "custom",
          path: ["sizeBytes"],
          message: "Images must not exceed 10 MiB.",
        });
      }
    } else if (data.kind === "pdf") {
      if (data.mimeType !== "application/pdf") {
        ctx.addIssue({
          code: "custom",
          path: ["mimeType"],
          message: "PDF uploads must use application/pdf.",
        });
      }
    }
  });
export type MediaUploadInitInput = z.infer<typeof mediaUploadInitSchema>;

export const mediaUploadInitResponseSchema = z.strictObject({
  mediaId: idSchema,
  uploadUrl: z.string(),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoDateTimeSchema,
});

export const mediaPatchSchema = z
  .strictObject({
    altText: textSchema(240).nullable().optional(),
    visibility: mediaVisibilitySchema.optional(),
  })
  .refine(
    (data) => data.altText !== undefined || data.visibility !== undefined,
    "At least one field must be provided.",
  );
export type MediaPatchInput = z.infer<typeof mediaPatchSchema>;

export const mediaListQuerySchema = pageQuerySchema.extend({
  kind: mediaKindSchema.optional(),
  state: mediaStateSchema.optional(),
  visibility: mediaVisibilitySchema.optional(),
  q: textSchema(120).optional(),
});

export const mediaFileQuerySchema = z.strictObject({
  variant: mediaVariantSchema.default("original"),
});

export const adminMediaItemSchema = z.strictObject({
  id: idSchema,
  kind: mediaKindSchema,
  state: mediaStateSchema,
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  sha256: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  altText: z.string().nullable(),
  variants: z.array(mediaVariantSchema),
  visibility: mediaVisibilitySchema,
  version: z.number().int().min(1),
  uploadedBy: z.string().nullable(),
  referencedByCount: z.number().int().min(0),
  expiresAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

// Contact Messages Contracts
export const contactMessageCreateSchema = z.strictObject({
  name: textSchema(100),
  email: z.string().trim().email().max(254),
  subject: textSchema(120),
  message: textSchema(3_000),
});
export type ContactMessageCreateInput = z.infer<typeof contactMessageCreateSchema>;

export const contactMessageAcceptedSchema = z.strictObject({
  accepted: z.literal(true),
});

export const contactMessageListQuerySchema = pageQuerySchema.extend({
  status: contactMessageStatusSchema.optional(),
  q: textSchema(120).optional(),
});

export const contactMessagePatchSchema = z.strictObject({
  status: z.enum(["read", "archived"]),
});
export type ContactMessagePatchInput = z.infer<typeof contactMessagePatchSchema>;

export const adminContactMessageSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  email: z.string(),
  subject: z.string(),
  message: z.string(),
  status: contactMessageStatusSchema,
  version: z.number().int().min(1),
  createdAt: isoDateTimeSchema,
  handledAt: isoDateTimeSchema.nullable(),
  expiresAt: isoDateTimeSchema,
});

// Audit Logs Contracts
export const auditLogListQuerySchema = pageQuerySchema.extend({
  resourceType: textSchema(64).optional(),
  resourceId: textSchema(128).optional(),
  actorUserId: textSchema(128).optional(),
  action: textSchema(80).optional(),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});

export const adminAuditLogSchema = z.strictObject({
  id: idSchema,
  actorUserId: z.string().nullable(),
  action: z.string(),
  resourceType: z.string(),
  resourceId: z.string(),
  requestId: z.string(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: isoDateTimeSchema,
});

// Admin Session, Dashboard, Administrators & Publication Events
export const adminSessionSchema = z.strictObject({
  user: z.strictObject({
    id: z.string(),
    email: z.string().email(),
    name: z.string(),
    role: adminRoleSchema,
    status: adminStatusSchema,
  }),
  session: z.strictObject({
    id: z.string(),
    expiresAt: isoDateTimeSchema,
  }),
});

export const adminMemberItemSchema = z.strictObject({
  userId: z.string(),
  email: z.string().email(),
  name: z.string(),
  role: adminRoleSchema,
  status: adminStatusSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export const adminMemberPatchSchema = z
  .strictObject({
    role: adminRoleSchema.optional(),
    status: adminStatusSchema.optional(),
  })
  .refine(
    (data) => data.role !== undefined || data.status !== undefined,
    "At least one of role or status must be provided.",
  );
export type AdminMemberPatchInput = z.infer<typeof adminMemberPatchSchema>;

export const publicationEventSchema = z.strictObject({
  id: idSchema,
  entryId: idSchema,
  entryVersion: z.number().int().min(1),
  eventType: outboxEventTypeSchema,
  payload: z.record(z.string(), z.unknown()),
  status: outboxStatusSchema,
  attempts: z.number().int().min(0),
  nextAttemptAt: isoDateTimeSchema,
  lastErrorCode: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  deliveredAt: isoDateTimeSchema.nullable(),
});

export const adminDashboardSchema = z.strictObject({
  counts: z.strictObject({
    projects: z.strictObject({
      draft: z.number().int().min(0),
      published: z.number().int().min(0),
      archived: z.number().int().min(0),
    }),
    posts: z.strictObject({
      draft: z.number().int().min(0),
      published: z.number().int().min(0),
      archived: z.number().int().min(0),
    }),
    media: z.strictObject({
      ready: z.number().int().min(0),
      pending: z.number().int().min(0),
    }),
    contactMessages: z
      .strictObject({
        new: z.number().int().min(0),
        read: z.number().int().min(0),
        archived: z.number().int().min(0),
      })
      .nullable(),
  }),
  sync: z.strictObject({
    pending: z.number().int().min(0),
    failed: z.number().int().min(0),
    dead: z.number().int().min(0),
    delivered: z.number().int().min(0),
  }),
  recentActivity: z.array(
    z.strictObject({
      id: idSchema,
      kind: z.string(),
      slug: z.string(),
      title: z.string(),
      status: z.string(),
      updatedAt: isoDateTimeSchema,
    }),
  ),
});
