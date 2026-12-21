CREATE TYPE "public"."roadmap_revision_status" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TYPE "public"."club_session_status" AS ENUM('PLANNED', 'COMPLETED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."club_session_visibility" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TABLE "club_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cohort_roadmap_id" uuid NOT NULL,
	"roadmap_revision_id" uuid NOT NULL,
	"week_id" uuid NOT NULL,
	"roadmap_session_template_id" uuid,
	"title" varchar(120) NOT NULL,
	"description" varchar(4000) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"location_or_meeting_link" varchar(512),
	"status" "club_session_status" DEFAULT 'PLANNED' NOT NULL,
	"visibility" "club_session_visibility" DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "club_session_date_order" CHECK ("club_sessions"."starts_at" < "club_sessions"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "cohort_roadmaps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cohort_id" uuid NOT NULL,
	"track_id" uuid NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"roadmap_revision_id" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"assigned_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "cohort_roadmaps_cohort_id_track_id_unique" UNIQUE("cohort_id","track_id"),
	CONSTRAINT "cohort_roadmaps_id_roadmap_revision_id_unique" UNIQUE("id","roadmap_revision_id")
);
--> statement-breakpoint
CREATE TABLE "roadmap_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"roadmap_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"status" "roadmap_revision_status" DEFAULT 'DRAFT' NOT NULL,
	"title_snapshot" varchar(120) NOT NULL,
	"summary_snapshot" varchar(4000) NOT NULL,
	"prerequisites" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published_at" timestamp with time zone,
	"published_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "roadmap_revisions_roadmap_id_revision_number_unique" UNIQUE("roadmap_id","revision_number"),
	CONSTRAINT "roadmap_revisions_id_roadmap_id_unique" UNIQUE("id","roadmap_id"),
	CONSTRAINT "roadmap_revision_publication" CHECK (("roadmap_revisions"."status" = 'PUBLISHED') = ("roadmap_revisions"."published_at" is not null and "roadmap_revisions"."published_by_user_id" is not null)),
	CONSTRAINT "roadmap_revision_number" CHECK ("roadmap_revisions"."revision_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "roadmap_session_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"roadmap_week_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" varchar(4000) NOT NULL,
	"objectives" jsonb NOT NULL,
	"suggested_weekday" integer,
	"suggested_duration_minutes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_session_templates_roadmap_week_id_position_unique" UNIQUE("roadmap_week_id","position"),
	CONSTRAINT "roadmap_session_templates_id_roadmap_week_id_unique" UNIQUE("id","roadmap_week_id"),
	CONSTRAINT "roadmap_template_position" CHECK ("roadmap_session_templates"."position" > 0),
	CONSTRAINT "roadmap_template_weekday" CHECK ("roadmap_session_templates"."suggested_weekday" between 1 and 7),
	CONSTRAINT "roadmap_template_duration" CHECK ("roadmap_session_templates"."suggested_duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "roadmap_weeks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"roadmap_revision_id" uuid NOT NULL,
	"week_number" integer NOT NULL,
	"title" varchar(120) NOT NULL,
	"objectives" jsonb NOT NULL,
	"milestone" varchar(400),
	"resources" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roadmap_weeks_roadmap_revision_id_week_number_unique" UNIQUE("roadmap_revision_id","week_number"),
	CONSTRAINT "roadmap_weeks_id_roadmap_revision_id_unique" UNIQUE("id","roadmap_revision_id"),
	CONSTRAINT "roadmap_week_number" CHECK ("roadmap_weeks"."week_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "roadmaps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"track_id" uuid NOT NULL,
	"slug" varchar(80) NOT NULL,
	"title" varchar(120) NOT NULL,
	"summary" varchar(4000) NOT NULL,
	"current_public_revision_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "roadmaps_slug_unique" UNIQUE("slug"),
	CONSTRAINT "roadmaps_id_track_id_unique" UNIQUE("id","track_id")
);
--> statement-breakpoint
CREATE TABLE "tracks" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" varchar(4000) NOT NULL,
	"sort_order" integer NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "tracks_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "club_sessions" ADD CONSTRAINT "club_session_pin_fk" FOREIGN KEY ("cohort_roadmap_id","roadmap_revision_id") REFERENCES "public"."cohort_roadmaps"("id","roadmap_revision_id") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "club_sessions" ADD CONSTRAINT "club_session_week_fk" FOREIGN KEY ("week_id","roadmap_revision_id") REFERENCES "public"."roadmap_weeks"("id","roadmap_revision_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_sessions" ADD CONSTRAINT "club_session_template_fk" FOREIGN KEY ("roadmap_session_template_id","week_id") REFERENCES "public"."roadmap_session_templates"("id","roadmap_week_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_roadmaps" ADD CONSTRAINT "cohort_roadmaps_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_roadmaps" ADD CONSTRAINT "cohort_roadmaps_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_roadmaps" ADD CONSTRAINT "cohort_roadmaps_assigned_by_user_id_users_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_roadmaps" ADD CONSTRAINT "cohort_roadmap_track_fk" FOREIGN KEY ("roadmap_id","track_id") REFERENCES "public"."roadmaps"("id","track_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_roadmaps" ADD CONSTRAINT "cohort_roadmap_revision_fk" FOREIGN KEY ("roadmap_revision_id","roadmap_id") REFERENCES "public"."roadmap_revisions"("id","roadmap_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_revisions" ADD CONSTRAINT "roadmap_revisions_roadmap_id_roadmaps_id_fk" FOREIGN KEY ("roadmap_id") REFERENCES "public"."roadmaps"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_revisions" ADD CONSTRAINT "roadmap_revisions_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_session_templates" ADD CONSTRAINT "roadmap_session_templates_roadmap_week_id_roadmap_weeks_id_fk" FOREIGN KEY ("roadmap_week_id") REFERENCES "public"."roadmap_weeks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmap_weeks" ADD CONSTRAINT "roadmap_weeks_roadmap_revision_id_roadmap_revisions_id_fk" FOREIGN KEY ("roadmap_revision_id") REFERENCES "public"."roadmap_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmaps" ADD CONSTRAINT "roadmaps_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roadmaps" ADD CONSTRAINT "roadmaps_current_public_revision_id_roadmap_revisions_id_fk" FOREIGN KEY ("current_public_revision_id") REFERENCES "public"."roadmap_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_sessions_pin_time_idx" ON "club_sessions" USING btree ("cohort_roadmap_id","starts_at","id");--> statement-breakpoint
CREATE INDEX "club_sessions_week_idx" ON "club_sessions" USING btree ("week_id","roadmap_revision_id");--> statement-breakpoint
CREATE INDEX "club_sessions_template_idx" ON "club_sessions" USING btree ("roadmap_session_template_id","week_id");--> statement-breakpoint
CREATE INDEX "cohort_roadmaps_track_idx" ON "cohort_roadmaps" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "cohort_roadmaps_roadmap_idx" ON "cohort_roadmaps" USING btree ("roadmap_id","track_id");--> statement-breakpoint
CREATE INDEX "cohort_roadmaps_revision_idx" ON "cohort_roadmaps" USING btree ("roadmap_revision_id","roadmap_id");--> statement-breakpoint
CREATE INDEX "cohort_roadmaps_assigner_idx" ON "cohort_roadmaps" USING btree ("assigned_by_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roadmap_one_draft_idx" ON "roadmap_revisions" USING btree ("roadmap_id") WHERE "roadmap_revisions"."status" = 'DRAFT';--> statement-breakpoint
CREATE INDEX "roadmap_revision_publisher_idx" ON "roadmap_revisions" USING btree ("published_by_user_id");--> statement-breakpoint
CREATE INDEX "roadmaps_track_created_idx" ON "roadmaps" USING btree ("track_id","created_at","id");--> statement-breakpoint
CREATE INDEX "roadmaps_created_idx" ON "roadmaps" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "roadmaps_public_revision_idx" ON "roadmaps" USING btree ("current_public_revision_id");--> statement-breakpoint
CREATE INDEX "tracks_created_idx" ON "tracks" USING btree ("created_at","id");--> statement-breakpoint
INSERT INTO "tracks" ("id", "slug", "name", "description", "sort_order") VALUES
  ('391600b4-713e-4903-95ed-7400ebbf9b60', 'leetcode', 'LeetCode', 'Algorithmic problem solving and coding practice.', 10),
  ('523c3432-e220-43d0-a2ce-28e835d95d63', 'app-factory', 'App Factory', 'Technical and project sessions for club cohorts.', 20);
