CREATE TYPE "public"."evaluation_case_state" AS ENUM('PENDING', 'DISPATCHING', 'SUBMITTED', 'PASSED', 'WRONG_ANSWER', 'COMPILE_ERROR', 'RUNTIME_ERROR', 'TIME_LIMIT', 'MEMORY_LIMIT', 'OUTPUT_LIMIT', 'SYSTEM_ERROR');--> statement-breakpoint
CREATE TYPE "public"."evaluation_kind" AS ENUM('PRACTICE', 'FINAL');--> statement-breakpoint
CREATE TYPE "public"."evaluation_state" AS ENUM('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."test_visibility" AS ENUM('SAMPLE', 'HIDDEN');--> statement-breakpoint
CREATE TABLE "evaluation_case_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"test_case_id" uuid,
	"position" integer NOT NULL,
	"provider_token" varchar(128),
	"state" "evaluation_case_state" DEFAULT 'PENDING' NOT NULL,
	"stdout" text,
	"safe_stderr" text,
	"cpu_ms" integer,
	"memory_kib" integer,
	"dispatch_started_at" timestamp with time zone,
	"polls" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp with time zone,
	"failure_code" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "evaluation_case_runs_provider_token_unique" UNIQUE("provider_token"),
	CONSTRAINT "evaluation_case_runs_evaluation_id_position_unique" UNIQUE("evaluation_id","position"),
	CONSTRAINT "evaluation_case_valid_numbers" CHECK ("evaluation_case_runs"."position" between 1 and 20 and "evaluation_case_runs"."polls" >= 0),
	CONSTRAINT "evaluation_case_output_limits" CHECK (octet_length("evaluation_case_runs"."stdout") <= 65536 and octet_length("evaluation_case_runs"."safe_stderr") <= 8192)
);
--> statement-breakpoint
CREATE TABLE "evaluation_test_cases" (
	"id" uuid PRIMARY KEY NOT NULL,
	"assignment_revision_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"visibility" "test_visibility" NOT NULL,
	"input_text" text NOT NULL,
	"expected_output" text NOT NULL,
	"weight" integer NOT NULL,
	"label" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "evaluation_test_cases_assignment_revision_id_position_unique" UNIQUE("assignment_revision_id","position"),
	CONSTRAINT "evaluation_test_position_weight" CHECK ("evaluation_test_cases"."position" between 1 and 20 and "evaluation_test_cases"."weight" > 0),
	CONSTRAINT "evaluation_test_byte_limits" CHECK (octet_length("evaluation_test_cases"."input_text") <= 16384 and octet_length("evaluation_test_cases"."expected_output") <= 16384)
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"assignment_revision_id" uuid NOT NULL,
	"submission_id" uuid,
	"user_id" uuid NOT NULL,
	"kind" "evaluation_kind" NOT NULL,
	"language" "code_language" NOT NULL,
	"source_snapshot" text NOT NULL,
	"custom_input" text,
	"state" "evaluation_state" DEFAULT 'QUEUED' NOT NULL,
	"result_score" integer,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"failure_code" varchar(64),
	"retry_reason" varchar(1000),
	"retry_of_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "evaluation_source_limits" CHECK (octet_length("evaluations"."source_snapshot") between 1 and 65536 and octet_length("evaluations"."custom_input") <= 16384),
	CONSTRAINT "evaluation_final_has_submission" CHECK ("evaluations"."kind" <> 'FINAL' or ("evaluations"."submission_id" is not null and "evaluations"."custom_input" is null))
);
--> statement-breakpoint
ALTER TABLE "evaluation_case_runs" ADD CONSTRAINT "evaluation_case_runs_evaluation_id_evaluations_id_fk" FOREIGN KEY ("evaluation_id") REFERENCES "public"."evaluations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_case_runs" ADD CONSTRAINT "evaluation_case_runs_test_case_id_evaluation_test_cases_id_fk" FOREIGN KEY ("test_case_id") REFERENCES "public"."evaluation_test_cases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluation_test_cases" ADD CONSTRAINT "evaluation_test_cases_assignment_revision_id_assignment_revisions_id_fk" FOREIGN KEY ("assignment_revision_id") REFERENCES "public"."assignment_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_assignment_revision_id_assignment_revisions_id_fk" FOREIGN KEY ("assignment_revision_id") REFERENCES "public"."assignment_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_retry_of_id_evaluations_id_fk" FOREIGN KEY ("retry_of_id") REFERENCES "public"."evaluations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evaluation_case_test_idx" ON "evaluation_case_runs" USING btree ("test_case_id");--> statement-breakpoint
CREATE INDEX "evaluation_case_dispatch_state_idx" ON "evaluation_case_runs" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "evaluation_one_active_final_idx" ON "evaluations" USING btree ("submission_id") WHERE "evaluations"."kind" = 'FINAL' and "evaluations"."state" in ('QUEUED','RUNNING');--> statement-breakpoint
CREATE UNIQUE INDEX "evaluation_one_direct_retry_idx" ON "evaluations" USING btree ("retry_of_id");--> statement-breakpoint
CREATE INDEX "evaluations_submission_created_idx" ON "evaluations" USING btree ("submission_id","created_at","id");--> statement-breakpoint
CREATE INDEX "evaluations_state_age_idx" ON "evaluations" USING btree ("state","created_at");--> statement-breakpoint
CREATE INDEX "evaluations_user_state_idx" ON "evaluations" USING btree ("user_id","state");--> statement-breakpoint
CREATE INDEX "evaluations_revision_idx" ON "evaluations" USING btree ("assignment_revision_id");