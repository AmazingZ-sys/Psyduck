CREATE TYPE "public"."admin_role" AS ENUM('owner', 'editor');--> statement-breakpoint
CREATE TYPE "public"."admin_status" AS ENUM('active', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."content_kind" AS ENUM('profile', 'settings', 'experience', 'skill', 'project', 'post', 'category', 'tag');--> statement-breakpoint
CREATE TYPE "public"."index_policy" AS ENUM('index', 'noindex');--> statement-breakpoint
CREATE TYPE "public"."media_kind" AS ENUM('image', 'pdf');--> statement-breakpoint
CREATE TYPE "public"."media_purpose" AS ENUM('cover', 'gallery', 'body', 'og', 'portrait', 'resume_pdf');--> statement-breakpoint
CREATE TYPE "public"."media_state" AS ENUM('pending', 'processing', 'ready', 'rejected', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."media_visibility" AS ENUM('private', 'public_eligible');--> statement-breakpoint
CREATE TYPE "public"."contact_message_status" AS ENUM('new', 'read', 'archived');--> statement-breakpoint
CREATE TYPE "public"."outbox_event_type" AS ENUM('published', 'archived', 'removed');--> statement-breakpoint
CREATE TYPE "public"."outbox_status" AS ENUM('pending', 'leased', 'delivered', 'failed', 'dead');--> statement-breakpoint
CREATE TABLE "admin_members" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" "admin_role" NOT NULL,
	"status" "admin_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "auth_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "auth_users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth_verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "content_kind" NOT NULL,
	"scope" text DEFAULT '' NOT NULL,
	"slug" text NOT NULL,
	"draft_revision_id" uuid,
	"published_revision_id" uuid,
	"first_published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_entries_scope_check" CHECK ((("content_entries"."kind" IN ('category', 'tag') AND "content_entries"."scope" IN ('project', 'post')) OR ("content_entries"."kind" NOT IN ('category', 'tag') AND "content_entries"."scope" = ''))),
	CONSTRAINT "content_entries_singleton_slug_check" CHECK (("content_entries"."kind" NOT IN ('profile', 'settings') OR "content_entries"."slug" = 'default'))
);
--> statement-breakpoint
CREATE TABLE "content_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"body_json" jsonb,
	"payload" jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"author_entry_id" uuid,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_revisions_entry_rev_unique" UNIQUE("entry_id","revision_number"),
	CONSTRAINT "content_revisions_entry_id_id_unique" UNIQUE("entry_id","id")
);
--> statement-breakpoint
CREATE TABLE "content_seo" (
	"revision_id" uuid PRIMARY KEY NOT NULL,
	"meta_title" text,
	"meta_description" text,
	"og_media_id" uuid,
	"index_policy" "index_policy"
);
--> statement-breakpoint
CREATE TABLE "revision_media_links" (
	"revision_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"purpose" "media_purpose" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"alt_override" text,
	CONSTRAINT "revision_media_links_revision_id_media_id_purpose_pk" PRIMARY KEY("revision_id","media_id","purpose")
);
--> statement-breakpoint
CREATE TABLE "revision_taxonomies" (
	"revision_id" uuid NOT NULL,
	"taxonomy_entry_id" uuid NOT NULL,
	CONSTRAINT "revision_taxonomies_revision_id_taxonomy_entry_id_pk" PRIMARY KEY("revision_id","taxonomy_entry_id")
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "media_kind" NOT NULL,
	"state" "media_state" DEFAULT 'pending' NOT NULL,
	"staging_key" text,
	"storage_key" text,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text,
	"width" integer,
	"height" integer,
	"alt_text" text,
	"variants" jsonb,
	"visibility" "media_visibility" DEFAULT 'private' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"uploaded_by" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_staging_key_unique" UNIQUE("staging_key"),
	CONSTRAINT "media_assets_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" text,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"request_id" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" "contact_message_status" DEFAULT 'new' NOT NULL,
	"idempotency_key_hash" text NOT NULL,
	"request_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"handled_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "contact_messages_idempotency_key_hash_unique" UNIQUE("idempotency_key_hash")
);
--> statement-breakpoint
CREATE TABLE "outbox_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"entry_version" integer NOT NULL,
	"event_type" "outbox_event_type" NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "outbox_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_token" uuid,
	"lease_expires_at" timestamp with time zone,
	"last_error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rate_limit_buckets" (
	"policy" text NOT NULL,
	"key_hash" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limit_buckets_policy_key_hash_window_start_pk" PRIMARY KEY("policy","key_hash","window_start")
);
--> statement-breakpoint
ALTER TABLE "admin_members" ADD CONSTRAINT "admin_members_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_entries" ADD CONSTRAINT "content_entries_draft_revision_fk" FOREIGN KEY ("id","draft_revision_id") REFERENCES "public"."content_revisions"("entry_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_entries" ADD CONSTRAINT "content_entries_published_revision_fk" FOREIGN KEY ("id","published_revision_id") REFERENCES "public"."content_revisions"("entry_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_entry_id_content_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."content_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_author_entry_id_content_entries_id_fk" FOREIGN KEY ("author_entry_id") REFERENCES "public"."content_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_revisions" ADD CONSTRAINT "content_revisions_created_by_auth_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."auth_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_seo" ADD CONSTRAINT "content_seo_revision_id_content_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."content_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_seo" ADD CONSTRAINT "content_seo_og_media_id_media_assets_id_fk" FOREIGN KEY ("og_media_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision_media_links" ADD CONSTRAINT "revision_media_links_revision_id_content_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."content_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision_media_links" ADD CONSTRAINT "revision_media_links_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision_taxonomies" ADD CONSTRAINT "revision_taxonomies_revision_id_content_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."content_revisions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision_taxonomies" ADD CONSTRAINT "revision_taxonomies_taxonomy_entry_id_content_entries_id_fk" FOREIGN KEY ("taxonomy_entry_id") REFERENCES "public"."content_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_auth_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."auth_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_auth_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."auth_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_entry_id_content_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."content_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_members_role_status_idx" ON "admin_members" USING btree ("role","status");--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_account_uidx" ON "auth_accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "auth_verifications_expires_at_idx" ON "auth_verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "content_entries_kind_scope_slug_uidx" ON "content_entries" USING btree ("kind","scope","slug");--> statement-breakpoint
CREATE INDEX "content_entries_public_list_idx" ON "content_entries" USING btree ("kind","first_published_at" desc,"id" desc) WHERE "content_entries"."published_revision_id" IS NOT NULL AND "content_entries"."archived_at" IS NULL AND "content_entries"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "content_entries_public_sitemap_idx" ON "content_entries" USING btree ("kind","slug") WHERE "content_entries"."published_revision_id" IS NOT NULL AND "content_entries"."archived_at" IS NULL AND "content_entries"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "content_entries_admin_list_idx" ON "content_entries" USING btree ("kind","updated_at" desc,"id" desc) WHERE "content_entries"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "content_revisions_author_entry_idx" ON "content_revisions" USING btree ("author_entry_id","entry_id");--> statement-breakpoint
CREATE INDEX "content_revisions_created_by_idx" ON "content_revisions" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "content_seo_og_media_idx" ON "content_seo" USING btree ("og_media_id");--> statement-breakpoint
CREATE INDEX "revision_media_links_media_rev_idx" ON "revision_media_links" USING btree ("media_id","revision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "revision_media_links_single_purpose_uidx" ON "revision_media_links" USING btree ("revision_id","purpose") WHERE "revision_media_links"."purpose" IN ('cover', 'og', 'portrait', 'resume_pdf');--> statement-breakpoint
CREATE INDEX "revision_taxonomies_taxonomy_rev_idx" ON "revision_taxonomies" USING btree ("taxonomy_entry_id","revision_id");--> statement-breakpoint
CREATE INDEX "media_assets_state_created_idx" ON "media_assets" USING btree ("state","created_at");--> statement-breakpoint
CREATE INDEX "media_assets_uploaded_by_idx" ON "media_assets" USING btree ("uploaded_by","created_at");--> statement-breakpoint
CREATE INDEX "media_assets_staging_expires_idx" ON "media_assets" USING btree ("expires_at") WHERE "media_assets"."state" IN ('pending', 'processing');--> statement-breakpoint
CREATE INDEX "audit_logs_resource_created_idx" ON "audit_logs" USING btree ("resource_type","resource_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_actor_created_idx" ON "audit_logs" USING btree ("actor_user_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_action_created_idx" ON "audit_logs" USING btree ("action","created_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX "contact_messages_status_created_idx" ON "contact_messages" USING btree ("status","created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX "contact_messages_expires_at_idx" ON "contact_messages" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "outbox_events_entry_version_type_uidx" ON "outbox_events" USING btree ("entry_id","entry_version","event_type");--> statement-breakpoint
CREATE INDEX "outbox_events_deliverable_idx" ON "outbox_events" USING btree ("next_attempt_at","id") WHERE "outbox_events"."status" IN ('pending', 'failed');--> statement-breakpoint
CREATE INDEX "outbox_events_lease_expires_idx" ON "outbox_events" USING btree ("lease_expires_at") WHERE "outbox_events"."status" = 'leased';--> statement-breakpoint
CREATE INDEX "rate_limit_buckets_expires_at_idx" ON "rate_limit_buckets" USING btree ("expires_at");