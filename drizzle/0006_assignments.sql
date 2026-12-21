CREATE TYPE "public"."assignment_kind" AS ENUM('CODE', 'REPORT', 'PROJECT');--> statement-breakpoint
CREATE TYPE "public"."assignment_lifecycle" AS ENUM('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."assignment_revision_state" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TYPE "public"."code_language" AS ENUM('javascript', 'python', 'cpp');--> statement-breakpoint
CREATE TYPE "public"."submission_status" AS ENUM('DRAFT', 'SUBMITTED', 'EVALUATING', 'REVIEW_PENDING', 'GRADED', 'EVALUATION_FAILED');--> statement-breakpoint
CREATE TABLE "assignment_revisions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"assignment_id" uuid NOT NULL,
	"revision_number" integer NOT NULL,
	"state" "assignment_revision_state" DEFAULT 'DRAFT' NOT NULL,
	"kind" "assignment_kind" NOT NULL,
	"title_snapshot" varchar(120) NOT NULL,
	"instructions_json" jsonb NOT NULL,
	"rubric_json" jsonb,
	"allowed_languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"starter_sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"public_examples" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_deliverables" jsonb NOT NULL,
	"max_score" integer NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "assignment_revisions_assignment_id_revision_number_unique" UNIQUE("assignment_id","revision_number"),
	CONSTRAINT "assignment_revisions_id_assignment_id_unique" UNIQUE("id","assignment_id"),
	CONSTRAINT "assignment_revision_numbers" CHECK ("assignment_revisions"."revision_number" > 0 and "assignment_revisions"."max_score" > 0),
	CONSTRAINT "assignment_revision_published" CHECK (("assignment_revisions"."state" = 'PUBLISHED') = ("assignment_revisions"."published_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"lifecycle" "assignment_lifecycle" DEFAULT 'DRAFT' NOT NULL,
	"publish_at" timestamp with time zone,
	"due_at" timestamp with time zone,
	"allow_late" boolean DEFAULT false NOT NULL,
	"max_attempts" integer,
	"current_revision_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "assignments_attempts" CHECK ("assignments"."max_attempts" > 0),
	CONSTRAINT "assignment_dates" CHECK ("assignments"."publish_at" is null or "assignments"."due_at" is null or "assignments"."publish_at" <= "assignments"."due_at")
);
--> statement-breakpoint
CREATE TABLE "submission_files" (
	"submission_id" uuid NOT NULL,
	"file_id" uuid PRIMARY KEY NOT NULL,
	"attached_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "submission_reviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"submission_id" uuid NOT NULL,
	"reviewer_user_id" uuid NOT NULL,
	"score" integer NOT NULL,
	"feedback" varchar(4000) NOT NULL,
	"override_reason" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submission_review_nonnegative" CHECK ("submission_reviews"."score" >= 0)
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"assignment_id" uuid NOT NULL,
	"assignment_revision_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" "submission_status" DEFAULT 'DRAFT' NOT NULL,
	"language" "code_language",
	"source_code" text,
	"written_response" text,
	"repository_url" varchar(1024),
	"submitted_at" timestamp with time zone,
	"is_late" boolean DEFAULT false NOT NULL,
	"final_score" integer,
	"feedback" varchar(4000),
	"graded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "submissions_assignment_id_user_id_attempt_number_unique" UNIQUE("assignment_id","user_id","attempt_number"),
	CONSTRAINT "submission_attempts_scores" CHECK ("submissions"."attempt_number" > 0 and ("submissions"."final_score" is null or "submissions"."final_score" >= 0)),
	CONSTRAINT "submission_finalized" CHECK (("submissions"."status" = 'DRAFT') = ("submissions"."submitted_at" is null)),
	CONSTRAINT "submission_code_size" CHECK (octet_length("submissions"."source_code") <= 65536 and octet_length("submissions"."written_response") <= 32768)
);
--> statement-breakpoint
ALTER TABLE "assignment_revisions" ADD CONSTRAINT "assignment_revisions_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_session_id_club_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."club_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_current_revision_id_assignment_revisions_id_fk" FOREIGN KEY ("current_revision_id") REFERENCES "public"."assignment_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_reviews" ADD CONSTRAINT "submission_reviews_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_reviews" ADD CONSTRAINT "submission_reviews_reviewer_user_id_users_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submission_revision_fk" FOREIGN KEY ("assignment_revision_id","assignment_id") REFERENCES "public"."assignment_revisions"("id","assignment_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assignment_one_draft_idx" ON "assignment_revisions" USING btree ("assignment_id") WHERE "assignment_revisions"."state" = 'DRAFT';--> statement-breakpoint
CREATE INDEX "assignments_session_created_idx" ON "assignments" USING btree ("session_id","created_at","id");--> statement-breakpoint
CREATE INDEX "assignments_revision_idx" ON "assignments" USING btree ("current_revision_id");--> statement-breakpoint
CREATE INDEX "submission_files_submission_idx" ON "submission_files" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "submission_reviews_submission_idx" ON "submission_reviews" USING btree ("submission_id","created_at","id");--> statement-breakpoint
CREATE INDEX "submission_reviews_reviewer_idx" ON "submission_reviews" USING btree ("reviewer_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submission_one_draft_idx" ON "submissions" USING btree ("assignment_id","user_id") WHERE "submissions"."status" = 'DRAFT';--> statement-breakpoint
CREATE INDEX "submissions_revision_idx" ON "submissions" USING btree ("assignment_revision_id","assignment_id");--> statement-breakpoint
CREATE INDEX "submissions_user_assignment_idx" ON "submissions" USING btree ("user_id","assignment_id");--> statement-breakpoint
CREATE INDEX "submissions_assignment_created_idx" ON "submissions" USING btree ("assignment_id","created_at","id");