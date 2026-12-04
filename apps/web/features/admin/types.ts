import type {
  AdminRole,
  AdminStatus,
  ContactMessageStatus,
  ContentKind,
  ContentStatus,
  IndexPolicy,
  MediaKind,
  MediaPurpose,
  MediaState,
  MediaVariant,
  MediaVisibility,
  OutboxEventType,
  OutboxStatus,
  TaxonomyScope,
} from "@psyduck/contracts";

export type AdminContentSummary = {
  id: string;
  kind: ContentKind;
  scope: string;
  slug: string;
  title: string;
  status: ContentStatus;
  version: number;
  hasDraftChanges: boolean;
  sortOrder: number;
  featured: boolean;
  firstPublishedAt: string | null;
  archivedAt: string | null;
  updatedAt: string;
  createdAt: string;
};

export type AdminSeoDetail = {
  metaTitle: string | null;
  metaDescription: string | null;
  ogMediaId: string | null;
  indexPolicy: IndexPolicy | null;
};

export type AdminRevisionMedia = {
  mediaId: string;
  purpose: MediaPurpose;
  position: number;
  altOverride: string | null;
  kind: MediaKind;
  mimeType: string;
  state: string;
  visibility: string;
  altText: string | null;
};

export type AdminRevisionTaxonomy = {
  id: string;
  kind: "category" | "tag";
  scope: TaxonomyScope;
  slug: string;
  label: string;
};

export type AdminRevisionDetail = {
  id: string;
  revisionNumber: number;
  schemaVersion: number;
  title: string;
  summary: string | null;
  body: Record<string, unknown> | null;
  payload: Record<string, unknown>;
  sortOrder: number;
  featured: boolean;
  authorEntryId: string | null;
  seo: AdminSeoDetail;
  taxonomies: AdminRevisionTaxonomy[];
  media: AdminRevisionMedia[];
  createdBy: string | null;
  createdAt: string;
};

export type AdminContentDetail = AdminContentSummary & {
  draftRevisionId: string | null;
  publishedRevisionId: string | null;
  draft: AdminRevisionDetail | null;
  published: AdminRevisionDetail | null;
  __etag?: string;
};

export type AdminPreviewData = {
  entryId: string;
  kind: ContentKind;
  slug: string;
  status: ContentStatus;
  version: number;
  source: "draft" | "published";
  revision: AdminRevisionDetail;
};

export type AdminLifecycleResult = {
  id: string;
  kind: ContentKind;
  slug: string;
  status: ContentStatus;
  version: number;
  hasDraftChanges: boolean;
  publishedRevisionId: string | null;
  eventId: string | null;
  syncStatus: OutboxStatus | null;
};

export type AdminMediaItem = {
  id: string;
  kind: MediaKind;
  state: MediaState;
  mimeType: string;
  sizeBytes: number;
  sha256: string | null;
  width: number | null;
  height: number | null;
  altText: string | null;
  variants: MediaVariant[];
  visibility: MediaVisibility;
  version: number;
  uploadedBy: string | null;
  referencedByCount: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  version: number;
  createdAt: string;
  handledAt: string | null;
  expiresAt: string;
};

export type AdminAuditLog = {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AdminMemberItem = {
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  createdAt: string;
  updatedAt: string;
};

export type PublicationEvent = {
  id: string;
  entryId: string;
  entryVersion: number;
  eventType: OutboxEventType;
  payload: Record<string, unknown>;
  status: OutboxStatus;
  attempts: number;
  nextAttemptAt: string;
  lastErrorCode: string | null;
  createdAt: string;
  deliveredAt: string | null;
};

export type AdminDashboardData = {
  counts: {
    projects: { draft: number; published: number; archived: number };
    posts: { draft: number; published: number; archived: number };
    media: { ready: number; pending: number };
    contactMessages: { new: number; read: number; archived: number } | null;
  };
  sync: {
    pending: number;
    failed: number;
    dead: number;
    delivered: number;
  };
  recentActivity: Array<{
    id: string;
    kind: string;
    slug: string;
    title: string;
    status: string;
    updatedAt: string;
  }>;
};
