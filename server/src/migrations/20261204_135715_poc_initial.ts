import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_role" AS ENUM('editor', 'publisher', 'admin');
  CREATE TYPE "public"."enum_people_role" AS ENUM('faculty', 'postdoc', 'phd', 'master', 'undergraduate', 'staff', 'visitor');
  CREATE TYPE "public"."enum_people_membership_status" AS ENUM('current', 'alumni');
  CREATE TYPE "public"."enum_people_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_people_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__people_v_version_role" AS ENUM('faculty', 'postdoc', 'phd', 'master', 'undergraduate', 'staff', 'visitor');
  CREATE TYPE "public"."enum__people_v_version_membership_status" AS ENUM('current', 'alumni');
  CREATE TYPE "public"."enum__people_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__people_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_publications_entry_type" AS ENUM('article', 'inproceedings', 'misc', 'techreport');
  CREATE TYPE "public"."enum_publications_academic_status" AS ENUM('published', 'preprint', 'accepted');
  CREATE TYPE "public"."enum_publications_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_publications_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__publications_v_version_entry_type" AS ENUM('article', 'inproceedings', 'misc', 'techreport');
  CREATE TYPE "public"."enum__publications_v_version_academic_status" AS ENUM('published', 'preprint', 'accepted');
  CREATE TYPE "public"."enum__publications_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__publications_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_news_date_precision" AS ENUM('day', 'month', 'year');
  CREATE TYPE "public"."enum_news_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_news_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__news_v_version_date_precision" AS ENUM('day', 'month', 'year');
  CREATE TYPE "public"."enum__news_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__news_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_media_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_media_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__media_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__media_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_content_events_action" AS ENUM('publish', 'withdraw');
  CREATE TYPE "public"."enum_site_settings_default_language" AS ENUM('en', 'zh');
  CREATE TYPE "public"."enum_site_settings_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_site_settings_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__site_settings_v_version_default_language" AS ENUM('en', 'zh');
  CREATE TYPE "public"."enum__site_settings_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__site_settings_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_home_settings_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_home_settings_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__home_settings_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__home_settings_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "users_sessions" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "created_at" timestamp(3) with time zone,
    "expires_at" timestamp(3) with time zone NOT NULL
  );

  CREATE TABLE "users" (
    "id" serial PRIMARY KEY NOT NULL,
    "display_name" varchar NOT NULL,
    "role" "enum_users_role" DEFAULT 'editor' NOT NULL,
    "active" boolean DEFAULT true,
    "linked_person_id" integer,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "email" varchar NOT NULL,
    "reset_password_token" varchar,
    "reset_password_expiration" timestamp(3) with time zone,
    "salt" varchar,
    "hash" varchar,
    "reset_password_requested_at" timestamp(3) with time zone,
    "login_attempts" numeric DEFAULT 0,
    "lock_until" timestamp(3) with time zone
  );

  CREATE TABLE "people_interests" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "value_en" varchar,
    "value_zh" varchar
  );

  CREATE TABLE "people" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar,
    "name_en" varchar,
    "name_zh" varchar,
    "role" "enum_people_role",
    "membership_status" "enum_people_membership_status" DEFAULT 'current',
    "title_en" varchar,
    "title_zh" varchar,
    "affiliation_en" varchar,
    "affiliation_zh" varchar,
    "start_year" numeric,
    "graduation_year" numeric,
    "degree_en" varchar,
    "degree_zh" varchar,
    "position_en" varchar,
    "position_zh" varchar,
    "destination_en" varchar,
    "destination_zh" varchar,
    "location_en" varchar,
    "location_zh" varchar,
    "source" varchar,
    "email" varchar,
    "email_public" boolean DEFAULT false,
    "website" varchar,
    "website_label_en" varchar,
    "website_label_zh" varchar,
    "scholar_url" varchar,
    "orcid" varchar,
    "github_url" varchar,
    "photo_id" integer,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_people_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_people_status" DEFAULT 'draft'
  );

  CREATE TABLE "_people_v_version_interests" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "value_en" varchar,
    "value_zh" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_people_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slug" varchar,
    "version_name_en" varchar,
    "version_name_zh" varchar,
    "version_role" "enum__people_v_version_role",
    "version_membership_status" "enum__people_v_version_membership_status" DEFAULT 'current',
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_affiliation_en" varchar,
    "version_affiliation_zh" varchar,
    "version_start_year" numeric,
    "version_graduation_year" numeric,
    "version_degree_en" varchar,
    "version_degree_zh" varchar,
    "version_position_en" varchar,
    "version_position_zh" varchar,
    "version_destination_en" varchar,
    "version_destination_zh" varchar,
    "version_location_en" varchar,
    "version_location_zh" varchar,
    "version_source" varchar,
    "version_email" varchar,
    "version_email_public" boolean DEFAULT false,
    "version_website" varchar,
    "version_website_label_en" varchar,
    "version_website_label_zh" varchar,
    "version_scholar_url" varchar,
    "version_orcid" varchar,
    "version_github_url" varchar,
    "version_photo_id" integer,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__people_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__people_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "publications_authors" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "display_name" varchar,
    "parsed_name" jsonb,
    "member_id" integer,
    "member_confirmed" boolean DEFAULT false
  );

  CREATE TABLE "publications_links" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "label" varchar,
    "url" varchar
  );

  CREATE TABLE "publications" (
    "id" serial PRIMARY KEY NOT NULL,
    "citation_key" varchar,
    "title" varchar,
    "year" numeric,
    "entry_type" "enum_publications_entry_type",
    "venue" varchar,
    "doi" varchar,
    "original_bibtex" varchar,
    "resolved_bibtex" varchar,
    "url" varchar,
    "volume" varchar,
    "number" varchar,
    "pages" varchar,
    "publisher" varchar,
    "note" varchar,
    "academic_status" "enum_publications_academic_status" DEFAULT 'published',
    "selected" boolean DEFAULT false,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_publications_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_publications_status" DEFAULT 'draft'
  );

  CREATE TABLE "publications_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "people_id" integer
  );

  CREATE TABLE "_publications_v_version_authors" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "display_name" varchar,
    "parsed_name" jsonb,
    "member_id" integer,
    "member_confirmed" boolean DEFAULT false,
    "_uuid" varchar
  );

  CREATE TABLE "_publications_v_version_links" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "label" varchar,
    "url" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_publications_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_citation_key" varchar,
    "version_title" varchar,
    "version_year" numeric,
    "version_entry_type" "enum__publications_v_version_entry_type",
    "version_venue" varchar,
    "version_doi" varchar,
    "version_original_bibtex" varchar,
    "version_resolved_bibtex" varchar,
    "version_url" varchar,
    "version_volume" varchar,
    "version_number" varchar,
    "version_pages" varchar,
    "version_publisher" varchar,
    "version_note" varchar,
    "version_academic_status" "enum__publications_v_version_academic_status" DEFAULT 'published',
    "version_selected" boolean DEFAULT false,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__publications_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__publications_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "_publications_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "people_id" integer
  );

  CREATE TABLE "news" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar,
    "event_date" timestamp(3) with time zone,
    "date_precision" "enum_news_date_precision" DEFAULT 'day',
    "display_date_en" varchar,
    "display_date_zh" varchar,
    "title_en" varchar,
    "title_zh" varchar,
    "summary_en" varchar,
    "summary_zh" varchar,
    "body_en" varchar,
    "body_zh" varchar,
    "featured" boolean DEFAULT false,
    "image_id" integer,
    "external_url" varchar,
    "publish_at" timestamp(3) with time zone,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_news_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_news_status" DEFAULT 'draft'
  );

  CREATE TABLE "news_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "publications_id" integer
  );

  CREATE TABLE "_news_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slug" varchar,
    "version_event_date" timestamp(3) with time zone,
    "version_date_precision" "enum__news_v_version_date_precision" DEFAULT 'day',
    "version_display_date_en" varchar,
    "version_display_date_zh" varchar,
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_summary_en" varchar,
    "version_summary_zh" varchar,
    "version_body_en" varchar,
    "version_body_zh" varchar,
    "version_featured" boolean DEFAULT false,
    "version_image_id" integer,
    "version_external_url" varchar,
    "version_publish_at" timestamp(3) with time zone,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__news_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__news_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "_news_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "publications_id" integer
  );

  CREATE TABLE "media" (
    "id" serial PRIMARY KEY NOT NULL,
    "alt_en" varchar,
    "alt_zh" varchar,
    "credit" varchar,
    "created_by_id" integer,
    "review_state" "enum_media_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_media_status" DEFAULT 'draft',
    "url" varchar,
    "thumbnail_u_r_l" varchar,
    "filename" varchar,
    "mime_type" varchar,
    "filesize" numeric,
    "width" numeric,
    "height" numeric,
    "focal_x" numeric,
    "focal_y" numeric
  );

  CREATE TABLE "_media_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_alt_en" varchar,
    "version_alt_zh" varchar,
    "version_credit" varchar,
    "version_created_by_id" integer,
    "version_review_state" "enum__media_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__media_v_version_status" DEFAULT 'draft',
    "version_url" varchar,
    "version_thumbnail_u_r_l" varchar,
    "version_filename" varchar,
    "version_mime_type" varchar,
    "version_filesize" numeric,
    "version_width" numeric,
    "version_height" numeric,
    "version_focal_x" numeric,
    "version_focal_y" numeric,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "content_events" (
    "id" serial PRIMARY KEY NOT NULL,
    "actor_id" integer NOT NULL,
    "entity_type" varchar NOT NULL,
    "entity_id" varchar NOT NULL,
    "action" "enum_content_events_action" NOT NULL,
    "from_revision" numeric NOT NULL,
    "to_revision" numeric NOT NULL,
    "version_id" varchar NOT NULL,
    "reason" varchar,
    "time" timestamp(3) with time zone NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "payload_kv" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "data" jsonb NOT NULL
  );

  CREATE TABLE "payload_locked_documents" (
    "id" serial PRIMARY KEY NOT NULL,
    "global_slug" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "payload_locked_documents_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "users_id" integer,
    "people_id" integer,
    "publications_id" integer,
    "news_id" integer,
    "media_id" integer,
    "content_events_id" integer
  );

  CREATE TABLE "payload_preferences" (
    "id" serial PRIMARY KEY NOT NULL,
    "key" varchar,
    "value" jsonb,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "payload_preferences_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "users_id" integer
  );

  CREATE TABLE "payload_migrations" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar,
    "batch" numeric,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "site_settings" (
    "id" serial PRIMARY KEY NOT NULL,
    "lab_name" varchar DEFAULT 'DOCIA Lab',
    "full_name_en" varchar,
    "full_name_zh" varchar,
    "university_en" varchar,
    "university_zh" varchar,
    "url" varchar,
    "default_language" "enum_site_settings_default_language" DEFAULT 'en',
    "contact" jsonb,
    "social" jsonb,
    "presentation" jsonb,
    "created_by_id" integer,
    "review_state" "enum_site_settings_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "_status" "enum_site_settings_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "_site_settings_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_lab_name" varchar DEFAULT 'DOCIA Lab',
    "version_full_name_en" varchar,
    "version_full_name_zh" varchar,
    "version_university_en" varchar,
    "version_university_zh" varchar,
    "version_url" varchar,
    "version_default_language" "enum__site_settings_v_version_default_language" DEFAULT 'en',
    "version_contact" jsonb,
    "version_social" jsonb,
    "version_presentation" jsonb,
    "version_created_by_id" integer,
    "version_review_state" "enum__site_settings_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version__status" "enum__site_settings_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "home_settings" (
    "id" serial PRIMARY KEY NOT NULL,
    "research_enabled" boolean DEFAULT true,
    "selected_publications_enabled" boolean DEFAULT true,
    "selected_publications_count" numeric DEFAULT 2,
    "moments_enabled" boolean DEFAULT true,
    "moments_count" numeric DEFAULT 3,
    "created_by_id" integer,
    "review_state" "enum_home_settings_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "_status" "enum_home_settings_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "_home_settings_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_research_enabled" boolean DEFAULT true,
    "version_selected_publications_enabled" boolean DEFAULT true,
    "version_selected_publications_count" numeric DEFAULT 2,
    "version_moments_enabled" boolean DEFAULT true,
    "version_moments_count" numeric DEFAULT 3,
    "version_created_by_id" integer,
    "version_review_state" "enum__home_settings_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version__status" "enum__home_settings_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "public_snapshot" (
    "id" serial PRIMARY KEY NOT NULL,
    "schema_version" numeric DEFAULT 1 NOT NULL,
    "revision" numeric DEFAULT 0 NOT NULL,
    "site" jsonb NOT NULL,
    "media" jsonb NOT NULL,
    "bibtex" jsonb NOT NULL,
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "users" ADD CONSTRAINT "users_linked_person_id_people_id_fk" FOREIGN KEY ("linked_person_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "people_interests" ADD CONSTRAINT "people_interests_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "people" ADD CONSTRAINT "people_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "people" ADD CONSTRAINT "people_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "people" ADD CONSTRAINT "people_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "people" ADD CONSTRAINT "people_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_people_v_version_interests" ADD CONSTRAINT "_people_v_version_interests_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_people_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_people_v" ADD CONSTRAINT "_people_v_parent_id_people_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_people_v" ADD CONSTRAINT "_people_v_version_photo_id_media_id_fk" FOREIGN KEY ("version_photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_people_v" ADD CONSTRAINT "_people_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_people_v" ADD CONSTRAINT "_people_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_people_v" ADD CONSTRAINT "_people_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "publications_authors" ADD CONSTRAINT "publications_authors_member_id_people_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "publications_authors" ADD CONSTRAINT "publications_authors_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "publications_links" ADD CONSTRAINT "publications_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "publications" ADD CONSTRAINT "publications_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "publications" ADD CONSTRAINT "publications_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "publications" ADD CONSTRAINT "publications_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "publications_rels" ADD CONSTRAINT "publications_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "publications_rels" ADD CONSTRAINT "publications_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_publications_v_version_authors" ADD CONSTRAINT "_publications_v_version_authors_member_id_people_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_publications_v_version_authors" ADD CONSTRAINT "_publications_v_version_authors_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_publications_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_publications_v_version_links" ADD CONSTRAINT "_publications_v_version_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_publications_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_publications_v" ADD CONSTRAINT "_publications_v_parent_id_publications_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."publications"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_publications_v" ADD CONSTRAINT "_publications_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_publications_v" ADD CONSTRAINT "_publications_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_publications_v" ADD CONSTRAINT "_publications_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_publications_v_rels" ADD CONSTRAINT "_publications_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_publications_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_publications_v_rels" ADD CONSTRAINT "_publications_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "news" ADD CONSTRAINT "news_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news" ADD CONSTRAINT "news_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news" ADD CONSTRAINT "news_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news" ADD CONSTRAINT "news_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "news_rels" ADD CONSTRAINT "news_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."news"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "news_rels" ADD CONSTRAINT "news_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_parent_id_news_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."news"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v_rels" ADD CONSTRAINT "_news_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_news_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_news_v_rels" ADD CONSTRAINT "_news_v_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_media_v" ADD CONSTRAINT "_media_v_parent_id_media_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_media_v" ADD CONSTRAINT "_media_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_media_v" ADD CONSTRAINT "_media_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_media_v" ADD CONSTRAINT "_media_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "content_events" ADD CONSTRAINT "content_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_news_fk" FOREIGN KEY ("news_id") REFERENCES "public"."news"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_content_events_fk" FOREIGN KEY ("content_events_id") REFERENCES "public"."content_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_site_settings_v" ADD CONSTRAINT "_site_settings_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_settings" ADD CONSTRAINT "home_settings_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_settings" ADD CONSTRAINT "home_settings_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home_settings" ADD CONSTRAINT "home_settings_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_settings_v" ADD CONSTRAINT "_home_settings_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_settings_v" ADD CONSTRAINT "_home_settings_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_settings_v" ADD CONSTRAINT "_home_settings_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_linked_person_idx" ON "users" USING btree ("linked_person_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE INDEX "people_interests_order_idx" ON "people_interests" USING btree ("_order");
  CREATE INDEX "people_interests_parent_id_idx" ON "people_interests" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "people_slug_idx" ON "people" USING btree ("slug");
  CREATE INDEX "people_photo_idx" ON "people" USING btree ("photo_id");
  CREATE INDEX "people_created_by_idx" ON "people" USING btree ("created_by_id");
  CREATE INDEX "people_review_review_submitted_by_idx" ON "people" USING btree ("review_submitted_by_id");
  CREATE INDEX "people_review_review_published_by_idx" ON "people" USING btree ("review_published_by_id");
  CREATE INDEX "people_updated_at_idx" ON "people" USING btree ("updated_at");
  CREATE INDEX "people_created_at_idx" ON "people" USING btree ("created_at");
  CREATE INDEX "people__status_idx" ON "people" USING btree ("_status");
  CREATE INDEX "_people_v_version_interests_order_idx" ON "_people_v_version_interests" USING btree ("_order");
  CREATE INDEX "_people_v_version_interests_parent_id_idx" ON "_people_v_version_interests" USING btree ("_parent_id");
  CREATE INDEX "_people_v_parent_idx" ON "_people_v" USING btree ("parent_id");
  CREATE INDEX "_people_v_version_version_slug_idx" ON "_people_v" USING btree ("version_slug");
  CREATE INDEX "_people_v_version_version_photo_idx" ON "_people_v" USING btree ("version_photo_id");
  CREATE INDEX "_people_v_version_version_created_by_idx" ON "_people_v" USING btree ("version_created_by_id");
  CREATE INDEX "_people_v_version_review_version_review_submitted_by_idx" ON "_people_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_people_v_version_review_version_review_published_by_idx" ON "_people_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_people_v_version_version_updated_at_idx" ON "_people_v" USING btree ("version_updated_at");
  CREATE INDEX "_people_v_version_version_created_at_idx" ON "_people_v" USING btree ("version_created_at");
  CREATE INDEX "_people_v_version_version__status_idx" ON "_people_v" USING btree ("version__status");
  CREATE INDEX "_people_v_created_at_idx" ON "_people_v" USING btree ("created_at");
  CREATE INDEX "_people_v_updated_at_idx" ON "_people_v" USING btree ("updated_at");
  CREATE INDEX "_people_v_latest_idx" ON "_people_v" USING btree ("latest");
  CREATE INDEX "publications_authors_order_idx" ON "publications_authors" USING btree ("_order");
  CREATE INDEX "publications_authors_parent_id_idx" ON "publications_authors" USING btree ("_parent_id");
  CREATE INDEX "publications_authors_member_idx" ON "publications_authors" USING btree ("member_id");
  CREATE INDEX "publications_links_order_idx" ON "publications_links" USING btree ("_order");
  CREATE INDEX "publications_links_parent_id_idx" ON "publications_links" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "publications_citation_key_idx" ON "publications" USING btree ("citation_key");
  CREATE UNIQUE INDEX "publications_doi_idx" ON "publications" USING btree ("doi");
  CREATE INDEX "publications_created_by_idx" ON "publications" USING btree ("created_by_id");
  CREATE INDEX "publications_review_review_submitted_by_idx" ON "publications" USING btree ("review_submitted_by_id");
  CREATE INDEX "publications_review_review_published_by_idx" ON "publications" USING btree ("review_published_by_id");
  CREATE INDEX "publications_updated_at_idx" ON "publications" USING btree ("updated_at");
  CREATE INDEX "publications_created_at_idx" ON "publications" USING btree ("created_at");
  CREATE INDEX "publications__status_idx" ON "publications" USING btree ("_status");
  CREATE INDEX "publications_rels_order_idx" ON "publications_rels" USING btree ("order");
  CREATE INDEX "publications_rels_parent_idx" ON "publications_rels" USING btree ("parent_id");
  CREATE INDEX "publications_rels_path_idx" ON "publications_rels" USING btree ("path");
  CREATE INDEX "publications_rels_people_id_idx" ON "publications_rels" USING btree ("people_id");
  CREATE INDEX "_publications_v_version_authors_order_idx" ON "_publications_v_version_authors" USING btree ("_order");
  CREATE INDEX "_publications_v_version_authors_parent_id_idx" ON "_publications_v_version_authors" USING btree ("_parent_id");
  CREATE INDEX "_publications_v_version_authors_member_idx" ON "_publications_v_version_authors" USING btree ("member_id");
  CREATE INDEX "_publications_v_version_links_order_idx" ON "_publications_v_version_links" USING btree ("_order");
  CREATE INDEX "_publications_v_version_links_parent_id_idx" ON "_publications_v_version_links" USING btree ("_parent_id");
  CREATE INDEX "_publications_v_parent_idx" ON "_publications_v" USING btree ("parent_id");
  CREATE INDEX "_publications_v_version_version_citation_key_idx" ON "_publications_v" USING btree ("version_citation_key");
  CREATE INDEX "_publications_v_version_version_doi_idx" ON "_publications_v" USING btree ("version_doi");
  CREATE INDEX "_publications_v_version_version_created_by_idx" ON "_publications_v" USING btree ("version_created_by_id");
  CREATE INDEX "_publications_v_version_review_version_review_submitted__idx" ON "_publications_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_publications_v_version_review_version_review_published__idx" ON "_publications_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_publications_v_version_version_updated_at_idx" ON "_publications_v" USING btree ("version_updated_at");
  CREATE INDEX "_publications_v_version_version_created_at_idx" ON "_publications_v" USING btree ("version_created_at");
  CREATE INDEX "_publications_v_version_version__status_idx" ON "_publications_v" USING btree ("version__status");
  CREATE INDEX "_publications_v_created_at_idx" ON "_publications_v" USING btree ("created_at");
  CREATE INDEX "_publications_v_updated_at_idx" ON "_publications_v" USING btree ("updated_at");
  CREATE INDEX "_publications_v_latest_idx" ON "_publications_v" USING btree ("latest");
  CREATE INDEX "_publications_v_rels_order_idx" ON "_publications_v_rels" USING btree ("order");
  CREATE INDEX "_publications_v_rels_parent_idx" ON "_publications_v_rels" USING btree ("parent_id");
  CREATE INDEX "_publications_v_rels_path_idx" ON "_publications_v_rels" USING btree ("path");
  CREATE INDEX "_publications_v_rels_people_id_idx" ON "_publications_v_rels" USING btree ("people_id");
  CREATE UNIQUE INDEX "news_slug_idx" ON "news" USING btree ("slug");
  CREATE INDEX "news_event_date_idx" ON "news" USING btree ("event_date");
  CREATE INDEX "news_image_idx" ON "news" USING btree ("image_id");
  CREATE INDEX "news_publish_at_idx" ON "news" USING btree ("publish_at");
  CREATE INDEX "news_created_by_idx" ON "news" USING btree ("created_by_id");
  CREATE INDEX "news_review_review_submitted_by_idx" ON "news" USING btree ("review_submitted_by_id");
  CREATE INDEX "news_review_review_published_by_idx" ON "news" USING btree ("review_published_by_id");
  CREATE INDEX "news_updated_at_idx" ON "news" USING btree ("updated_at");
  CREATE INDEX "news_created_at_idx" ON "news" USING btree ("created_at");
  CREATE INDEX "news__status_idx" ON "news" USING btree ("_status");
  CREATE INDEX "news_rels_order_idx" ON "news_rels" USING btree ("order");
  CREATE INDEX "news_rels_parent_idx" ON "news_rels" USING btree ("parent_id");
  CREATE INDEX "news_rels_path_idx" ON "news_rels" USING btree ("path");
  CREATE INDEX "news_rels_publications_id_idx" ON "news_rels" USING btree ("publications_id");
  CREATE INDEX "_news_v_parent_idx" ON "_news_v" USING btree ("parent_id");
  CREATE INDEX "_news_v_version_version_slug_idx" ON "_news_v" USING btree ("version_slug");
  CREATE INDEX "_news_v_version_version_event_date_idx" ON "_news_v" USING btree ("version_event_date");
  CREATE INDEX "_news_v_version_version_image_idx" ON "_news_v" USING btree ("version_image_id");
  CREATE INDEX "_news_v_version_version_publish_at_idx" ON "_news_v" USING btree ("version_publish_at");
  CREATE INDEX "_news_v_version_version_created_by_idx" ON "_news_v" USING btree ("version_created_by_id");
  CREATE INDEX "_news_v_version_review_version_review_submitted_by_idx" ON "_news_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_news_v_version_review_version_review_published_by_idx" ON "_news_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_news_v_version_version_updated_at_idx" ON "_news_v" USING btree ("version_updated_at");
  CREATE INDEX "_news_v_version_version_created_at_idx" ON "_news_v" USING btree ("version_created_at");
  CREATE INDEX "_news_v_version_version__status_idx" ON "_news_v" USING btree ("version__status");
  CREATE INDEX "_news_v_created_at_idx" ON "_news_v" USING btree ("created_at");
  CREATE INDEX "_news_v_updated_at_idx" ON "_news_v" USING btree ("updated_at");
  CREATE INDEX "_news_v_latest_idx" ON "_news_v" USING btree ("latest");
  CREATE INDEX "_news_v_rels_order_idx" ON "_news_v_rels" USING btree ("order");
  CREATE INDEX "_news_v_rels_parent_idx" ON "_news_v_rels" USING btree ("parent_id");
  CREATE INDEX "_news_v_rels_path_idx" ON "_news_v_rels" USING btree ("path");
  CREATE INDEX "_news_v_rels_publications_id_idx" ON "_news_v_rels" USING btree ("publications_id");
  CREATE INDEX "media_created_by_idx" ON "media" USING btree ("created_by_id");
  CREATE INDEX "media_review_review_submitted_by_idx" ON "media" USING btree ("review_submitted_by_id");
  CREATE INDEX "media_review_review_published_by_idx" ON "media" USING btree ("review_published_by_id");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE INDEX "media__status_idx" ON "media" USING btree ("_status");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "_media_v_parent_idx" ON "_media_v" USING btree ("parent_id");
  CREATE INDEX "_media_v_version_version_created_by_idx" ON "_media_v" USING btree ("version_created_by_id");
  CREATE INDEX "_media_v_version_review_version_review_submitted_by_idx" ON "_media_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_media_v_version_review_version_review_published_by_idx" ON "_media_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_media_v_version_version_updated_at_idx" ON "_media_v" USING btree ("version_updated_at");
  CREATE INDEX "_media_v_version_version_created_at_idx" ON "_media_v" USING btree ("version_created_at");
  CREATE INDEX "_media_v_version_version__status_idx" ON "_media_v" USING btree ("version__status");
  CREATE INDEX "_media_v_version_version_filename_idx" ON "_media_v" USING btree ("version_filename");
  CREATE INDEX "_media_v_created_at_idx" ON "_media_v" USING btree ("created_at");
  CREATE INDEX "_media_v_updated_at_idx" ON "_media_v" USING btree ("updated_at");
  CREATE INDEX "_media_v_latest_idx" ON "_media_v" USING btree ("latest");
  CREATE INDEX "content_events_actor_idx" ON "content_events" USING btree ("actor_id");
  CREATE INDEX "content_events_updated_at_idx" ON "content_events" USING btree ("updated_at");
  CREATE INDEX "content_events_created_at_idx" ON "content_events" USING btree ("created_at");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_locked_documents_rels_people_id_idx" ON "payload_locked_documents_rels" USING btree ("people_id");
  CREATE INDEX "payload_locked_documents_rels_publications_id_idx" ON "payload_locked_documents_rels" USING btree ("publications_id");
  CREATE INDEX "payload_locked_documents_rels_news_id_idx" ON "payload_locked_documents_rels" USING btree ("news_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_content_events_id_idx" ON "payload_locked_documents_rels" USING btree ("content_events_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "site_settings_created_by_idx" ON "site_settings" USING btree ("created_by_id");
  CREATE INDEX "site_settings_review_review_submitted_by_idx" ON "site_settings" USING btree ("review_submitted_by_id");
  CREATE INDEX "site_settings_review_review_published_by_idx" ON "site_settings" USING btree ("review_published_by_id");
  CREATE INDEX "site_settings__status_idx" ON "site_settings" USING btree ("_status");
  CREATE INDEX "_site_settings_v_version_version_created_by_idx" ON "_site_settings_v" USING btree ("version_created_by_id");
  CREATE INDEX "_site_settings_v_version_review_version_review_submitted_idx" ON "_site_settings_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_site_settings_v_version_review_version_review_published_idx" ON "_site_settings_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_site_settings_v_version_version__status_idx" ON "_site_settings_v" USING btree ("version__status");
  CREATE INDEX "_site_settings_v_created_at_idx" ON "_site_settings_v" USING btree ("created_at");
  CREATE INDEX "_site_settings_v_updated_at_idx" ON "_site_settings_v" USING btree ("updated_at");
  CREATE INDEX "_site_settings_v_latest_idx" ON "_site_settings_v" USING btree ("latest");
  CREATE INDEX "home_settings_created_by_idx" ON "home_settings" USING btree ("created_by_id");
  CREATE INDEX "home_settings_review_review_submitted_by_idx" ON "home_settings" USING btree ("review_submitted_by_id");
  CREATE INDEX "home_settings_review_review_published_by_idx" ON "home_settings" USING btree ("review_published_by_id");
  CREATE INDEX "home_settings__status_idx" ON "home_settings" USING btree ("_status");
  CREATE INDEX "_home_settings_v_version_version_created_by_idx" ON "_home_settings_v" USING btree ("version_created_by_id");
  CREATE INDEX "_home_settings_v_version_review_version_review_submitted_idx" ON "_home_settings_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_home_settings_v_version_review_version_review_published_idx" ON "_home_settings_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_home_settings_v_version_version__status_idx" ON "_home_settings_v" USING btree ("version__status");
  CREATE INDEX "_home_settings_v_created_at_idx" ON "_home_settings_v" USING btree ("created_at");
  CREATE INDEX "_home_settings_v_updated_at_idx" ON "_home_settings_v" USING btree ("updated_at");
  CREATE INDEX "_home_settings_v_latest_idx" ON "_home_settings_v" USING btree ("latest");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "people_interests" CASCADE;
  DROP TABLE "people" CASCADE;
  DROP TABLE "_people_v_version_interests" CASCADE;
  DROP TABLE "_people_v" CASCADE;
  DROP TABLE "publications_authors" CASCADE;
  DROP TABLE "publications_links" CASCADE;
  DROP TABLE "publications" CASCADE;
  DROP TABLE "publications_rels" CASCADE;
  DROP TABLE "_publications_v_version_authors" CASCADE;
  DROP TABLE "_publications_v_version_links" CASCADE;
  DROP TABLE "_publications_v" CASCADE;
  DROP TABLE "_publications_v_rels" CASCADE;
  DROP TABLE "news" CASCADE;
  DROP TABLE "news_rels" CASCADE;
  DROP TABLE "_news_v" CASCADE;
  DROP TABLE "_news_v_rels" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "_media_v" CASCADE;
  DROP TABLE "content_events" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TABLE "_site_settings_v" CASCADE;
  DROP TABLE "home_settings" CASCADE;
  DROP TABLE "_home_settings_v" CASCADE;
  DROP TABLE "public_snapshot" CASCADE;
  DROP TYPE "public"."enum_users_role";
  DROP TYPE "public"."enum_people_role";
  DROP TYPE "public"."enum_people_membership_status";
  DROP TYPE "public"."enum_people_review_state";
  DROP TYPE "public"."enum_people_status";
  DROP TYPE "public"."enum__people_v_version_role";
  DROP TYPE "public"."enum__people_v_version_membership_status";
  DROP TYPE "public"."enum__people_v_version_review_state";
  DROP TYPE "public"."enum__people_v_version_status";
  DROP TYPE "public"."enum_publications_entry_type";
  DROP TYPE "public"."enum_publications_academic_status";
  DROP TYPE "public"."enum_publications_review_state";
  DROP TYPE "public"."enum_publications_status";
  DROP TYPE "public"."enum__publications_v_version_entry_type";
  DROP TYPE "public"."enum__publications_v_version_academic_status";
  DROP TYPE "public"."enum__publications_v_version_review_state";
  DROP TYPE "public"."enum__publications_v_version_status";
  DROP TYPE "public"."enum_news_date_precision";
  DROP TYPE "public"."enum_news_review_state";
  DROP TYPE "public"."enum_news_status";
  DROP TYPE "public"."enum__news_v_version_date_precision";
  DROP TYPE "public"."enum__news_v_version_review_state";
  DROP TYPE "public"."enum__news_v_version_status";
  DROP TYPE "public"."enum_media_review_state";
  DROP TYPE "public"."enum_media_status";
  DROP TYPE "public"."enum__media_v_version_review_state";
  DROP TYPE "public"."enum__media_v_version_status";
  DROP TYPE "public"."enum_content_events_action";
  DROP TYPE "public"."enum_site_settings_default_language";
  DROP TYPE "public"."enum_site_settings_review_state";
  DROP TYPE "public"."enum_site_settings_status";
  DROP TYPE "public"."enum__site_settings_v_version_default_language";
  DROP TYPE "public"."enum__site_settings_v_version_review_state";
  DROP TYPE "public"."enum__site_settings_v_version_status";
  DROP TYPE "public"."enum_home_settings_review_state";
  DROP TYPE "public"."enum_home_settings_status";
  DROP TYPE "public"."enum__home_settings_v_version_review_state";
  DROP TYPE "public"."enum__home_settings_v_version_status";`)
}
