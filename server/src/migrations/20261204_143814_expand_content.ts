import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_research_areas_icon" AS ENUM('network', 'agents', 'contour');
  CREATE TYPE "public"."enum_research_areas_demo" AS ENUM('', 'network', 'distributed', 'optimizer');
  CREATE TYPE "public"."enum_research_areas_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_research_areas_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__research_areas_v_version_icon" AS ENUM('network', 'agents', 'contour');
  CREATE TYPE "public"."enum__research_areas_v_version_demo" AS ENUM('', 'network', 'distributed', 'optimizer');
  CREATE TYPE "public"."enum__research_areas_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__research_areas_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_honors_date_precision" AS ENUM('day', 'month', 'year');
  CREATE TYPE "public"."enum_honors_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_honors_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__honors_v_version_date_precision" AS ENUM('day', 'month', 'year');
  CREATE TYPE "public"."enum__honors_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__honors_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_gallery_albums_date_precision" AS ENUM('day', 'month', 'year', 'unknown');
  CREATE TYPE "public"."enum_gallery_albums_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_gallery_albums_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__gallery_albums_v_version_date_precision" AS ENUM('day', 'month', 'year', 'unknown');
  CREATE TYPE "public"."enum__gallery_albums_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__gallery_albums_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_recruitment_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum_recruitment_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__recruitment_v_version_review_state" AS ENUM('draft', 'inReview', 'published', 'withdrawn');
  CREATE TYPE "public"."enum__recruitment_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "research_areas" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar,
    "title_en" varchar,
    "title_zh" varchar,
    "summary_en" varchar,
    "summary_zh" varchar,
    "question_en" varchar,
    "question_zh" varchar,
    "body_en" varchar,
    "body_zh" varchar,
    "icon" "enum_research_areas_icon" DEFAULT 'network',
    "demo" "enum_research_areas_demo",
    "image_id" integer,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_research_areas_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_research_areas_status" DEFAULT 'draft'
  );

  CREATE TABLE "research_areas_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "publications_id" integer
  );

  CREATE TABLE "_research_areas_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slug" varchar,
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_summary_en" varchar,
    "version_summary_zh" varchar,
    "version_question_en" varchar,
    "version_question_zh" varchar,
    "version_body_en" varchar,
    "version_body_zh" varchar,
    "version_icon" "enum__research_areas_v_version_icon" DEFAULT 'network',
    "version_demo" "enum__research_areas_v_version_demo",
    "version_image_id" integer,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__research_areas_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__research_areas_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "_research_areas_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "publications_id" integer
  );

  CREATE TABLE "honors" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar,
    "event_date" timestamp(3) with time zone,
    "date_precision" "enum_honors_date_precision" DEFAULT 'day',
    "display_date_en" varchar,
    "display_date_zh" varchar,
    "title_en" varchar,
    "title_zh" varchar,
    "organization_en" varchar,
    "organization_zh" varchar,
    "description_en" varchar,
    "description_zh" varchar,
    "recipient_text_en" varchar,
    "recipient_text_zh" varchar,
    "related_publication_id" integer,
    "image_id" integer,
    "link" varchar,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_honors_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_honors_status" DEFAULT 'draft'
  );

  CREATE TABLE "honors_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "people_id" integer
  );

  CREATE TABLE "_honors_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slug" varchar,
    "version_event_date" timestamp(3) with time zone,
    "version_date_precision" "enum__honors_v_version_date_precision" DEFAULT 'day',
    "version_display_date_en" varchar,
    "version_display_date_zh" varchar,
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_organization_en" varchar,
    "version_organization_zh" varchar,
    "version_description_en" varchar,
    "version_description_zh" varchar,
    "version_recipient_text_en" varchar,
    "version_recipient_text_zh" varchar,
    "version_related_publication_id" integer,
    "version_image_id" integer,
    "version_link" varchar,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__honors_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__honors_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "_honors_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "people_id" integer
  );

  CREATE TABLE "gallery_albums_photos" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "stable_id" varchar,
    "image_id" integer,
    "alt_en" varchar,
    "alt_zh" varchar,
    "credit" varchar
  );

  CREATE TABLE "gallery_albums" (
    "id" serial PRIMARY KEY NOT NULL,
    "slug" varchar,
    "event_date" timestamp(3) with time zone,
    "date_precision" "enum_gallery_albums_date_precision" DEFAULT 'day',
    "display_date_en" varchar,
    "display_date_zh" varchar,
    "title_en" varchar,
    "title_zh" varchar,
    "description_en" varchar,
    "description_zh" varchar,
    "cover_id" integer,
    "order" numeric DEFAULT 100,
    "created_by_id" integer,
    "review_state" "enum_gallery_albums_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_gallery_albums_status" DEFAULT 'draft'
  );

  CREATE TABLE "_gallery_albums_v_version_photos" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "stable_id" varchar,
    "image_id" integer,
    "alt_en" varchar,
    "alt_zh" varchar,
    "credit" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_gallery_albums_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_slug" varchar,
    "version_event_date" timestamp(3) with time zone,
    "version_date_precision" "enum__gallery_albums_v_version_date_precision" DEFAULT 'day',
    "version_display_date_en" varchar,
    "version_display_date_zh" varchar,
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_description_en" varchar,
    "version_description_zh" varchar,
    "version_cover_id" integer,
    "version_order" numeric DEFAULT 100,
    "version_created_by_id" integer,
    "version_review_state" "enum__gallery_albums_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__gallery_albums_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "recruitment" (
    "id" serial PRIMARY KEY NOT NULL,
    "title_en" varchar,
    "title_zh" varchar,
    "body_en" varchar,
    "body_zh" varchar,
    "last_confirmed_at" timestamp(3) with time zone,
    "contact" varchar,
    "created_by_id" integer,
    "review_state" "enum_recruitment_review_state" DEFAULT 'draft',
    "review_submitted_version_id" varchar,
    "review_content_hash" varchar,
    "review_submitted_by_id" integer,
    "review_submitted_at" timestamp(3) with time zone,
    "review_published_by_id" integer,
    "review_published_at" timestamp(3) with time zone,
    "_status" "enum_recruitment_status" DEFAULT 'draft',
    "updated_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone
  );

  CREATE TABLE "_recruitment_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "version_title_en" varchar,
    "version_title_zh" varchar,
    "version_body_en" varchar,
    "version_body_zh" varchar,
    "version_last_confirmed_at" timestamp(3) with time zone,
    "version_contact" varchar,
    "version_created_by_id" integer,
    "version_review_state" "enum__recruitment_v_version_review_state" DEFAULT 'draft',
    "version_review_submitted_version_id" varchar,
    "version_review_content_hash" varchar,
    "version_review_submitted_by_id" integer,
    "version_review_submitted_at" timestamp(3) with time zone,
    "version_review_published_by_id" integer,
    "version_review_published_at" timestamp(3) with time zone,
    "version__status" "enum__recruitment_v_version_status" DEFAULT 'draft',
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  ALTER TABLE "publications_rels" ADD COLUMN "research_areas_id" integer;
  ALTER TABLE "_publications_v_rels" ADD COLUMN "research_areas_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "research_areas_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "honors_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "gallery_albums_id" integer;
  ALTER TABLE "research_areas" ADD CONSTRAINT "research_areas_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_areas" ADD CONSTRAINT "research_areas_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_areas" ADD CONSTRAINT "research_areas_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_areas" ADD CONSTRAINT "research_areas_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "research_areas_rels" ADD CONSTRAINT "research_areas_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."research_areas"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "research_areas_rels" ADD CONSTRAINT "research_areas_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_research_areas_v" ADD CONSTRAINT "_research_areas_v_parent_id_research_areas_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."research_areas"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_areas_v" ADD CONSTRAINT "_research_areas_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_areas_v" ADD CONSTRAINT "_research_areas_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_areas_v" ADD CONSTRAINT "_research_areas_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_areas_v" ADD CONSTRAINT "_research_areas_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_research_areas_v_rels" ADD CONSTRAINT "_research_areas_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_research_areas_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_research_areas_v_rels" ADD CONSTRAINT "_research_areas_v_rels_publications_fk" FOREIGN KEY ("publications_id") REFERENCES "public"."publications"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "honors" ADD CONSTRAINT "honors_related_publication_id_publications_id_fk" FOREIGN KEY ("related_publication_id") REFERENCES "public"."publications"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "honors" ADD CONSTRAINT "honors_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "honors" ADD CONSTRAINT "honors_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "honors" ADD CONSTRAINT "honors_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "honors" ADD CONSTRAINT "honors_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "honors_rels" ADD CONSTRAINT "honors_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."honors"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "honors_rels" ADD CONSTRAINT "honors_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_parent_id_honors_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."honors"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_version_related_publication_id_publications_id_fk" FOREIGN KEY ("version_related_publication_id") REFERENCES "public"."publications"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_version_image_id_media_id_fk" FOREIGN KEY ("version_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v" ADD CONSTRAINT "_honors_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_honors_v_rels" ADD CONSTRAINT "_honors_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_honors_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_honors_v_rels" ADD CONSTRAINT "_honors_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "gallery_albums_photos" ADD CONSTRAINT "gallery_albums_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gallery_albums_photos" ADD CONSTRAINT "gallery_albums_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."gallery_albums"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gallery_albums" ADD CONSTRAINT "gallery_albums_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v_version_photos" ADD CONSTRAINT "_gallery_albums_v_version_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v_version_photos" ADD CONSTRAINT "_gallery_albums_v_version_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_gallery_albums_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v" ADD CONSTRAINT "_gallery_albums_v_parent_id_gallery_albums_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."gallery_albums"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v" ADD CONSTRAINT "_gallery_albums_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v" ADD CONSTRAINT "_gallery_albums_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v" ADD CONSTRAINT "_gallery_albums_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gallery_albums_v" ADD CONSTRAINT "_gallery_albums_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "recruitment" ADD CONSTRAINT "recruitment_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "recruitment" ADD CONSTRAINT "recruitment_review_submitted_by_id_users_id_fk" FOREIGN KEY ("review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "recruitment" ADD CONSTRAINT "recruitment_review_published_by_id_users_id_fk" FOREIGN KEY ("review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_recruitment_v" ADD CONSTRAINT "_recruitment_v_version_created_by_id_users_id_fk" FOREIGN KEY ("version_created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_recruitment_v" ADD CONSTRAINT "_recruitment_v_version_review_submitted_by_id_users_id_fk" FOREIGN KEY ("version_review_submitted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_recruitment_v" ADD CONSTRAINT "_recruitment_v_version_review_published_by_id_users_id_fk" FOREIGN KEY ("version_review_published_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "research_areas_slug_idx" ON "research_areas" USING btree ("slug");
  CREATE INDEX "research_areas_image_idx" ON "research_areas" USING btree ("image_id");
  CREATE INDEX "research_areas_created_by_idx" ON "research_areas" USING btree ("created_by_id");
  CREATE INDEX "research_areas_review_review_submitted_by_idx" ON "research_areas" USING btree ("review_submitted_by_id");
  CREATE INDEX "research_areas_review_review_published_by_idx" ON "research_areas" USING btree ("review_published_by_id");
  CREATE INDEX "research_areas_updated_at_idx" ON "research_areas" USING btree ("updated_at");
  CREATE INDEX "research_areas_created_at_idx" ON "research_areas" USING btree ("created_at");
  CREATE INDEX "research_areas__status_idx" ON "research_areas" USING btree ("_status");
  CREATE INDEX "research_areas_rels_order_idx" ON "research_areas_rels" USING btree ("order");
  CREATE INDEX "research_areas_rels_parent_idx" ON "research_areas_rels" USING btree ("parent_id");
  CREATE INDEX "research_areas_rels_path_idx" ON "research_areas_rels" USING btree ("path");
  CREATE INDEX "research_areas_rels_publications_id_idx" ON "research_areas_rels" USING btree ("publications_id");
  CREATE INDEX "_research_areas_v_parent_idx" ON "_research_areas_v" USING btree ("parent_id");
  CREATE INDEX "_research_areas_v_version_version_slug_idx" ON "_research_areas_v" USING btree ("version_slug");
  CREATE INDEX "_research_areas_v_version_version_image_idx" ON "_research_areas_v" USING btree ("version_image_id");
  CREATE INDEX "_research_areas_v_version_version_created_by_idx" ON "_research_areas_v" USING btree ("version_created_by_id");
  CREATE INDEX "_research_areas_v_version_review_version_review_submitte_idx" ON "_research_areas_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_research_areas_v_version_review_version_review_publishe_idx" ON "_research_areas_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_research_areas_v_version_version_updated_at_idx" ON "_research_areas_v" USING btree ("version_updated_at");
  CREATE INDEX "_research_areas_v_version_version_created_at_idx" ON "_research_areas_v" USING btree ("version_created_at");
  CREATE INDEX "_research_areas_v_version_version__status_idx" ON "_research_areas_v" USING btree ("version__status");
  CREATE INDEX "_research_areas_v_created_at_idx" ON "_research_areas_v" USING btree ("created_at");
  CREATE INDEX "_research_areas_v_updated_at_idx" ON "_research_areas_v" USING btree ("updated_at");
  CREATE INDEX "_research_areas_v_latest_idx" ON "_research_areas_v" USING btree ("latest");
  CREATE INDEX "_research_areas_v_rels_order_idx" ON "_research_areas_v_rels" USING btree ("order");
  CREATE INDEX "_research_areas_v_rels_parent_idx" ON "_research_areas_v_rels" USING btree ("parent_id");
  CREATE INDEX "_research_areas_v_rels_path_idx" ON "_research_areas_v_rels" USING btree ("path");
  CREATE INDEX "_research_areas_v_rels_publications_id_idx" ON "_research_areas_v_rels" USING btree ("publications_id");
  CREATE UNIQUE INDEX "honors_slug_idx" ON "honors" USING btree ("slug");
  CREATE INDEX "honors_event_date_idx" ON "honors" USING btree ("event_date");
  CREATE INDEX "honors_related_publication_idx" ON "honors" USING btree ("related_publication_id");
  CREATE INDEX "honors_image_idx" ON "honors" USING btree ("image_id");
  CREATE INDEX "honors_created_by_idx" ON "honors" USING btree ("created_by_id");
  CREATE INDEX "honors_review_review_submitted_by_idx" ON "honors" USING btree ("review_submitted_by_id");
  CREATE INDEX "honors_review_review_published_by_idx" ON "honors" USING btree ("review_published_by_id");
  CREATE INDEX "honors_updated_at_idx" ON "honors" USING btree ("updated_at");
  CREATE INDEX "honors_created_at_idx" ON "honors" USING btree ("created_at");
  CREATE INDEX "honors__status_idx" ON "honors" USING btree ("_status");
  CREATE INDEX "honors_rels_order_idx" ON "honors_rels" USING btree ("order");
  CREATE INDEX "honors_rels_parent_idx" ON "honors_rels" USING btree ("parent_id");
  CREATE INDEX "honors_rels_path_idx" ON "honors_rels" USING btree ("path");
  CREATE INDEX "honors_rels_people_id_idx" ON "honors_rels" USING btree ("people_id");
  CREATE INDEX "_honors_v_parent_idx" ON "_honors_v" USING btree ("parent_id");
  CREATE INDEX "_honors_v_version_version_slug_idx" ON "_honors_v" USING btree ("version_slug");
  CREATE INDEX "_honors_v_version_version_event_date_idx" ON "_honors_v" USING btree ("version_event_date");
  CREATE INDEX "_honors_v_version_version_related_publication_idx" ON "_honors_v" USING btree ("version_related_publication_id");
  CREATE INDEX "_honors_v_version_version_image_idx" ON "_honors_v" USING btree ("version_image_id");
  CREATE INDEX "_honors_v_version_version_created_by_idx" ON "_honors_v" USING btree ("version_created_by_id");
  CREATE INDEX "_honors_v_version_review_version_review_submitted_by_idx" ON "_honors_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_honors_v_version_review_version_review_published_by_idx" ON "_honors_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_honors_v_version_version_updated_at_idx" ON "_honors_v" USING btree ("version_updated_at");
  CREATE INDEX "_honors_v_version_version_created_at_idx" ON "_honors_v" USING btree ("version_created_at");
  CREATE INDEX "_honors_v_version_version__status_idx" ON "_honors_v" USING btree ("version__status");
  CREATE INDEX "_honors_v_created_at_idx" ON "_honors_v" USING btree ("created_at");
  CREATE INDEX "_honors_v_updated_at_idx" ON "_honors_v" USING btree ("updated_at");
  CREATE INDEX "_honors_v_latest_idx" ON "_honors_v" USING btree ("latest");
  CREATE INDEX "_honors_v_rels_order_idx" ON "_honors_v_rels" USING btree ("order");
  CREATE INDEX "_honors_v_rels_parent_idx" ON "_honors_v_rels" USING btree ("parent_id");
  CREATE INDEX "_honors_v_rels_path_idx" ON "_honors_v_rels" USING btree ("path");
  CREATE INDEX "_honors_v_rels_people_id_idx" ON "_honors_v_rels" USING btree ("people_id");
  CREATE INDEX "gallery_albums_photos_order_idx" ON "gallery_albums_photos" USING btree ("_order");
  CREATE INDEX "gallery_albums_photos_parent_id_idx" ON "gallery_albums_photos" USING btree ("_parent_id");
  CREATE INDEX "gallery_albums_photos_stable_id_idx" ON "gallery_albums_photos" USING btree ("stable_id");
  CREATE INDEX "gallery_albums_photos_image_idx" ON "gallery_albums_photos" USING btree ("image_id");
  CREATE UNIQUE INDEX "gallery_albums_slug_idx" ON "gallery_albums" USING btree ("slug");
  CREATE INDEX "gallery_albums_event_date_idx" ON "gallery_albums" USING btree ("event_date");
  CREATE INDEX "gallery_albums_cover_idx" ON "gallery_albums" USING btree ("cover_id");
  CREATE INDEX "gallery_albums_created_by_idx" ON "gallery_albums" USING btree ("created_by_id");
  CREATE INDEX "gallery_albums_review_review_submitted_by_idx" ON "gallery_albums" USING btree ("review_submitted_by_id");
  CREATE INDEX "gallery_albums_review_review_published_by_idx" ON "gallery_albums" USING btree ("review_published_by_id");
  CREATE INDEX "gallery_albums_updated_at_idx" ON "gallery_albums" USING btree ("updated_at");
  CREATE INDEX "gallery_albums_created_at_idx" ON "gallery_albums" USING btree ("created_at");
  CREATE INDEX "gallery_albums__status_idx" ON "gallery_albums" USING btree ("_status");
  CREATE INDEX "_gallery_albums_v_version_photos_order_idx" ON "_gallery_albums_v_version_photos" USING btree ("_order");
  CREATE INDEX "_gallery_albums_v_version_photos_parent_id_idx" ON "_gallery_albums_v_version_photos" USING btree ("_parent_id");
  CREATE INDEX "_gallery_albums_v_version_photos_stable_id_idx" ON "_gallery_albums_v_version_photos" USING btree ("stable_id");
  CREATE INDEX "_gallery_albums_v_version_photos_image_idx" ON "_gallery_albums_v_version_photos" USING btree ("image_id");
  CREATE INDEX "_gallery_albums_v_parent_idx" ON "_gallery_albums_v" USING btree ("parent_id");
  CREATE INDEX "_gallery_albums_v_version_version_slug_idx" ON "_gallery_albums_v" USING btree ("version_slug");
  CREATE INDEX "_gallery_albums_v_version_version_event_date_idx" ON "_gallery_albums_v" USING btree ("version_event_date");
  CREATE INDEX "_gallery_albums_v_version_version_cover_idx" ON "_gallery_albums_v" USING btree ("version_cover_id");
  CREATE INDEX "_gallery_albums_v_version_version_created_by_idx" ON "_gallery_albums_v" USING btree ("version_created_by_id");
  CREATE INDEX "_gallery_albums_v_version_review_version_review_submitte_idx" ON "_gallery_albums_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_gallery_albums_v_version_review_version_review_publishe_idx" ON "_gallery_albums_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_gallery_albums_v_version_version_updated_at_idx" ON "_gallery_albums_v" USING btree ("version_updated_at");
  CREATE INDEX "_gallery_albums_v_version_version_created_at_idx" ON "_gallery_albums_v" USING btree ("version_created_at");
  CREATE INDEX "_gallery_albums_v_version_version__status_idx" ON "_gallery_albums_v" USING btree ("version__status");
  CREATE INDEX "_gallery_albums_v_created_at_idx" ON "_gallery_albums_v" USING btree ("created_at");
  CREATE INDEX "_gallery_albums_v_updated_at_idx" ON "_gallery_albums_v" USING btree ("updated_at");
  CREATE INDEX "_gallery_albums_v_latest_idx" ON "_gallery_albums_v" USING btree ("latest");
  CREATE INDEX "recruitment_last_confirmed_at_idx" ON "recruitment" USING btree ("last_confirmed_at");
  CREATE INDEX "recruitment_created_by_idx" ON "recruitment" USING btree ("created_by_id");
  CREATE INDEX "recruitment_review_review_submitted_by_idx" ON "recruitment" USING btree ("review_submitted_by_id");
  CREATE INDEX "recruitment_review_review_published_by_idx" ON "recruitment" USING btree ("review_published_by_id");
  CREATE INDEX "recruitment__status_idx" ON "recruitment" USING btree ("_status");
  CREATE INDEX "_recruitment_v_version_version_last_confirmed_at_idx" ON "_recruitment_v" USING btree ("version_last_confirmed_at");
  CREATE INDEX "_recruitment_v_version_version_created_by_idx" ON "_recruitment_v" USING btree ("version_created_by_id");
  CREATE INDEX "_recruitment_v_version_review_version_review_submitted_b_idx" ON "_recruitment_v" USING btree ("version_review_submitted_by_id");
  CREATE INDEX "_recruitment_v_version_review_version_review_published_b_idx" ON "_recruitment_v" USING btree ("version_review_published_by_id");
  CREATE INDEX "_recruitment_v_version_version__status_idx" ON "_recruitment_v" USING btree ("version__status");
  CREATE INDEX "_recruitment_v_created_at_idx" ON "_recruitment_v" USING btree ("created_at");
  CREATE INDEX "_recruitment_v_updated_at_idx" ON "_recruitment_v" USING btree ("updated_at");
  CREATE INDEX "_recruitment_v_latest_idx" ON "_recruitment_v" USING btree ("latest");
  ALTER TABLE "publications_rels" ADD CONSTRAINT "publications_rels_research_areas_fk" FOREIGN KEY ("research_areas_id") REFERENCES "public"."research_areas"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_publications_v_rels" ADD CONSTRAINT "_publications_v_rels_research_areas_fk" FOREIGN KEY ("research_areas_id") REFERENCES "public"."research_areas"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_research_areas_fk" FOREIGN KEY ("research_areas_id") REFERENCES "public"."research_areas"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_honors_fk" FOREIGN KEY ("honors_id") REFERENCES "public"."honors"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_gallery_albums_fk" FOREIGN KEY ("gallery_albums_id") REFERENCES "public"."gallery_albums"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "publications_rels_research_areas_id_idx" ON "publications_rels" USING btree ("research_areas_id");
  CREATE INDEX "_publications_v_rels_research_areas_id_idx" ON "_publications_v_rels" USING btree ("research_areas_id");
  CREATE INDEX "payload_locked_documents_rels_research_areas_id_idx" ON "payload_locked_documents_rels" USING btree ("research_areas_id");
  CREATE INDEX "payload_locked_documents_rels_honors_id_idx" ON "payload_locked_documents_rels" USING btree ("honors_id");
  CREATE INDEX "payload_locked_documents_rels_gallery_albums_id_idx" ON "payload_locked_documents_rels" USING btree ("gallery_albums_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "research_areas" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "research_areas_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_research_areas_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_research_areas_v_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "honors" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "honors_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_honors_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_honors_v_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "gallery_albums_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "gallery_albums" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_gallery_albums_v_version_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_gallery_albums_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "recruitment" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_recruitment_v" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "research_areas" CASCADE;
  DROP TABLE "research_areas_rels" CASCADE;
  DROP TABLE "_research_areas_v" CASCADE;
  DROP TABLE "_research_areas_v_rels" CASCADE;
  DROP TABLE "honors" CASCADE;
  DROP TABLE "honors_rels" CASCADE;
  DROP TABLE "_honors_v" CASCADE;
  DROP TABLE "_honors_v_rels" CASCADE;
  DROP TABLE "gallery_albums_photos" CASCADE;
  DROP TABLE "gallery_albums" CASCADE;
  DROP TABLE "_gallery_albums_v_version_photos" CASCADE;
  DROP TABLE "_gallery_albums_v" CASCADE;
  DROP TABLE "recruitment" CASCADE;
  DROP TABLE "_recruitment_v" CASCADE;
  ALTER TABLE "publications_rels" DROP CONSTRAINT "publications_rels_research_areas_fk";

  ALTER TABLE "_publications_v_rels" DROP CONSTRAINT "_publications_v_rels_research_areas_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_research_areas_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_honors_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_gallery_albums_fk";

  DROP INDEX "publications_rels_research_areas_id_idx";
  DROP INDEX "_publications_v_rels_research_areas_id_idx";
  DROP INDEX "payload_locked_documents_rels_research_areas_id_idx";
  DROP INDEX "payload_locked_documents_rels_honors_id_idx";
  DROP INDEX "payload_locked_documents_rels_gallery_albums_id_idx";
  ALTER TABLE "publications_rels" DROP COLUMN "research_areas_id";
  ALTER TABLE "_publications_v_rels" DROP COLUMN "research_areas_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "research_areas_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "honors_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "gallery_albums_id";
  DROP TYPE "public"."enum_research_areas_icon";
  DROP TYPE "public"."enum_research_areas_demo";
  DROP TYPE "public"."enum_research_areas_review_state";
  DROP TYPE "public"."enum_research_areas_status";
  DROP TYPE "public"."enum__research_areas_v_version_icon";
  DROP TYPE "public"."enum__research_areas_v_version_demo";
  DROP TYPE "public"."enum__research_areas_v_version_review_state";
  DROP TYPE "public"."enum__research_areas_v_version_status";
  DROP TYPE "public"."enum_honors_date_precision";
  DROP TYPE "public"."enum_honors_review_state";
  DROP TYPE "public"."enum_honors_status";
  DROP TYPE "public"."enum__honors_v_version_date_precision";
  DROP TYPE "public"."enum__honors_v_version_review_state";
  DROP TYPE "public"."enum__honors_v_version_status";
  DROP TYPE "public"."enum_gallery_albums_date_precision";
  DROP TYPE "public"."enum_gallery_albums_review_state";
  DROP TYPE "public"."enum_gallery_albums_status";
  DROP TYPE "public"."enum__gallery_albums_v_version_date_precision";
  DROP TYPE "public"."enum__gallery_albums_v_version_review_state";
  DROP TYPE "public"."enum__gallery_albums_v_version_status";
  DROP TYPE "public"."enum_recruitment_review_state";
  DROP TYPE "public"."enum_recruitment_status";
  DROP TYPE "public"."enum__recruitment_v_version_review_state";
  DROP TYPE "public"."enum__recruitment_v_version_status";`)
}
