CREATE TYPE "public"."application_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN');--> statement-breakpoint
CREATE TYPE "public"."cohort_lifecycle" AS ENUM('DRAFT', 'UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."enrolment_status" AS ENUM('ACTIVE', 'COMPLETED', 'WITHDRAWN');--> statement-breakpoint
CREATE TYPE "public"."semester_status" AS ENUM('PLANNED', 'ACTIVE', 'COMPLETED', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cohort_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"email_snapshot" varchar(254) NOT NULL,
	"full_name" varchar(100) NOT NULL,
	"programme_of_study" varchar(120) NOT NULL,
	"year_of_study" integer,
	"motivation" varchar(2000) NOT NULL,
	"personal_email_confirmed" boolean NOT NULL,
	"privacy_notice_version" varchar(80) NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"status" "application_status" DEFAULT 'PENDING' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_user_id" uuid,
	"reviewer_note" varchar(2000),
	"reopen_reason" varchar(1000),
	"public_decision_message" varchar(2000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "applications_cohort_id_user_id_unique" UNIQUE("cohort_id","user_id"),
	CONSTRAINT "application_study_year" CHECK ("applications"."year_of_study" is null or "applications"."year_of_study" between 1 and 8),
	CONSTRAINT "application_personal_confirmation" CHECK ("applications"."personal_email_confirmed")
);
--> statement-breakpoint
CREATE TABLE "cohort_enrolments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"cohort_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "enrolment_status" DEFAULT 'ACTIVE' NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"leader_note" varchar(1000),
	"approved_application_id" uuid,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "cohort_enrolments_cohort_id_user_id_unique" UNIQUE("cohort_id","user_id"),
	CONSTRAINT "cohort_enrolment_completed" CHECK (("cohort_enrolments"."status" = 'COMPLETED') = ("cohort_enrolments"."completed_at" is not null)),
	CONSTRAINT "cohort_enrolment_withdrawn" CHECK (("cohort_enrolments"."status" = 'WITHDRAWN') = ("cohort_enrolments"."withdrawn_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "cohorts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"semester_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"public_description" varchar(4000) NOT NULL,
	"lifecycle" "cohort_lifecycle" DEFAULT 'DRAFT' NOT NULL,
	"registration_enabled" boolean DEFAULT false NOT NULL,
	"registration_opens_at" timestamp with time zone NOT NULL,
	"registration_closes_at" timestamp with time zone NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"capacity" integer,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "cohorts_slug_unique" UNIQUE("slug"),
	CONSTRAINT "cohort_dates_ordered" CHECK ("cohorts"."starts_at" <= "cohorts"."ends_at" and "cohorts"."registration_opens_at" < "cohorts"."registration_closes_at"
    and "cohorts"."registration_closes_at" <= "cohorts"."ends_at"),
	CONSTRAINT "cohort_capacity_positive" CHECK ("cohorts"."capacity" is null or "cohorts"."capacity" > 0),
	CONSTRAINT "cohort_publication" CHECK (("cohorts"."lifecycle" = 'DRAFT') = ("cohorts"."published_at" is null))
);
--> statement-breakpoint
CREATE TABLE "semesters" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "semester_status" DEFAULT 'PLANNED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "semesters_slug_unique" UNIQUE("slug"),
	CONSTRAINT "semester_dates_ordered" CHECK ("semesters"."start_date" <= "semesters"."end_date")
);
--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_enrolments" ADD CONSTRAINT "cohort_enrolments_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_enrolments" ADD CONSTRAINT "cohort_enrolments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_enrolments" ADD CONSTRAINT "cohort_enrolments_approved_application_id_applications_id_fk" FOREIGN KEY ("approved_application_id") REFERENCES "public"."applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohort_enrolments" ADD CONSTRAINT "cohort_enrolments_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_semester_id_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."semesters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_cohort_status_submitted_idx" ON "applications" USING btree ("cohort_id","status","submitted_at","id");--> statement-breakpoint
CREATE INDEX "applications_user_submitted_idx" ON "applications" USING btree ("user_id","submitted_at","id");--> statement-breakpoint
CREATE INDEX "applications_reviewer_idx" ON "applications" USING btree ("reviewed_by_user_id");--> statement-breakpoint
CREATE INDEX "cohort_enrolments_capacity_idx" ON "cohort_enrolments" USING btree ("cohort_id","status","id");--> statement-breakpoint
CREATE INDEX "cohort_enrolments_user_idx" ON "cohort_enrolments" USING btree ("user_id","status","id");--> statement-breakpoint
CREATE INDEX "cohort_enrolments_application_idx" ON "cohort_enrolments" USING btree ("approved_application_id");--> statement-breakpoint
CREATE INDEX "cohort_enrolments_creator_idx" ON "cohort_enrolments" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "cohorts_semester_idx" ON "cohorts" USING btree ("semester_id");--> statement-breakpoint
CREATE INDEX "cohorts_lifecycle_idx" ON "cohorts" USING btree ("lifecycle","created_at","id");--> statement-breakpoint
CREATE INDEX "cohorts_created_idx" ON "cohorts" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "semesters_created_idx" ON "semesters" USING btree ("created_at","id");