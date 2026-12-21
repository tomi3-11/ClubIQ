CREATE TYPE "public"."attendance_status" AS ENUM('PRESENT', 'ABSENT', 'EXCUSED', 'LATE');--> statement-breakpoint
CREATE TYPE "public"."file_purpose" AS ENUM('REPORT_IMAGE', 'STUDENT_REPORT', 'CONTRACT_PDF');--> statement-breakpoint
CREATE TYPE "public"."file_resource" AS ENUM('report', 'submission', 'contract');--> statement-breakpoint
CREATE TYPE "public"."file_state" AS ENUM('ALLOCATED', 'QUARANTINED', 'READY', 'REJECTED', 'DELETED');--> statement-breakpoint
CREATE TYPE "public"."report_kind" AS ENUM('SESSION', 'GENERAL');--> statement-breakpoint
CREATE TYPE "public"."report_revision_state" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TYPE "public"."report_visibility" AS ENUM('COHORT', 'CLUB', 'LEADERS');--> statement-breakpoint
CREATE TABLE "attendance" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "attendance_status" NOT NULL,
	"recorded_by_user_id" uuid NOT NULL,
	"note" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "attendance_session_id_user_id_unique" UNIQUE("session_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"uploader_user_id" uuid NOT NULL,
	"cohort_id" uuid,
	"purpose" "file_purpose" NOT NULL,
	"intended_resource_type" "file_resource" NOT NULL,
	"intended_resource_id" uuid NOT NULL,
	"storage_key" varchar(180) NOT NULL,
	"safe_original_name" varchar(120) NOT NULL,
	"mime_type" varchar(80) NOT NULL,
	"size_bytes" integer NOT NULL,
	"content_hash" varchar(64),
	"state" "file_state" DEFAULT 'ALLOCATED' NOT NULL,
	"expires_at" timestamp with time zone,
	"token_issued_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "files_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "files_valid_scope" CHECK (("files"."purpose" = 'REPORT_IMAGE' and "files"."intended_resource_type" = 'report')
    or ("files"."purpose" = 'STUDENT_REPORT' and "files"."intended_resource_type" = 'submission')
    or ("files"."purpose" = 'CONTRACT_PDF' and "files"."intended_resource_type" = 'contract')),
	CONSTRAINT "files_valid_media" CHECK ("files"."size_bytes" > 0 and
    (case when "files"."purpose" = 'REPORT_IMAGE' then "files"."mime_type" in ('image/jpeg','image/png') and "files"."size_bytes" <= 5242880
      else "files"."mime_type" = 'application/pdf' and "files"."size_bytes" <= 10485760 end)),
	CONSTRAINT "files_ready_hash" CHECK ("files"."state" <> 'READY' or "files"."content_hash" is not null)
);
--> statement-breakpoint
CREATE TABLE "report_revision_files" (
	"revision_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"alt_text" varchar(400),
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_revision_files_revision_id_file_id_pk" PRIMARY KEY("revision_id","file_id"),
	CONSTRAINT "report_revision_files_revision_id_position_unique" UNIQUE("revision_id","position"),
	CONSTRAINT "report_file_position" CHECK ("report_revision_files"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "report_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"report_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"state" "report_revision_state" DEFAULT 'DRAFT' NOT NULL,
	"title" varchar(120) NOT NULL,
	"summary" varchar(2000) NOT NULL,
	"content_json" jsonb NOT NULL,
	"authored_by_user_id" uuid NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "report_revisions_report_id_revision_number_unique" UNIQUE("report_id","revision_number"),
	CONSTRAINT "report_revision_publication" CHECK (("report_revisions"."state" = 'PUBLISHED') = ("report_revisions"."published_at" is not null)),
	CONSTRAINT "report_revision_number" CHECK ("report_revisions"."revision_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid,
	"cohort_id" uuid,
	"semester_id" uuid,
	"author_user_id" uuid NOT NULL,
	"kind" "report_kind" NOT NULL,
	"visibility" "report_visibility" DEFAULT 'LEADERS' NOT NULL,
	"current_published_revision_id" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "reports_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "report_session_scope" CHECK (("reports"."kind" = 'SESSION') = ("reports"."session_id" is not null)),
	CONSTRAINT "report_cohort_scope" CHECK ("reports"."cohort_id" is not null or ("reports"."visibility" <> 'COHORT' and "reports"."kind" <> 'SESSION'))
);
--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_session_id_club_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."club_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploader_user_id_users_id_fk" FOREIGN KEY ("uploader_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revision_files" ADD CONSTRAINT "report_revision_files_revision_id_report_revisions_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."report_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revision_files" ADD CONSTRAINT "report_revision_files_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revisions" ADD CONSTRAINT "report_revisions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_revisions" ADD CONSTRAINT "report_revisions_authored_by_user_id_users_id_fk" FOREIGN KEY ("authored_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_session_id_club_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."club_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_current_published_revision_id_report_revisions_id_fk" FOREIGN KEY ("current_published_revision_id") REFERENCES "public"."report_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_user_created_idx" ON "attendance" USING btree ("user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "attendance_recorder_idx" ON "attendance" USING btree ("recorded_by_user_id");--> statement-breakpoint
CREATE INDEX "files_uploader_state_idx" ON "files" USING btree ("uploader_user_id","state");--> statement-breakpoint
CREATE INDEX "files_cohort_state_idx" ON "files" USING btree ("cohort_id","state");--> statement-breakpoint
CREATE INDEX "files_resource_idx" ON "files" USING btree ("intended_resource_type","intended_resource_id");--> statement-breakpoint
CREATE INDEX "files_expiry_idx" ON "files" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "report_files_file_idx" ON "report_revision_files" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "report_one_draft_idx" ON "report_revisions" USING btree ("report_id") WHERE "report_revisions"."state" = 'DRAFT';--> statement-breakpoint
CREATE INDEX "report_revision_author_idx" ON "report_revisions" USING btree ("authored_by_user_id");--> statement-breakpoint
CREATE INDEX "reports_cohort_created_idx" ON "reports" USING btree ("cohort_id","created_at","id");--> statement-breakpoint
CREATE INDEX "reports_semester_created_idx" ON "reports" USING btree ("semester_id","created_at","id");--> statement-breakpoint
CREATE INDEX "reports_created_idx" ON "reports" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "reports_author_idx" ON "reports" USING btree ("author_user_id");--> statement-breakpoint
CREATE INDEX "reports_publication_idx" ON "reports" USING btree ("current_published_revision_id");