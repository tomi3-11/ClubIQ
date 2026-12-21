CREATE TYPE "public"."outbox_status" AS ENUM('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"actor_user_id" uuid,
	"action" varchar(80) NOT NULL,
	"resource_type" varchar(64) NOT NULL,
	"resource_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"safe_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_metadata_size" CHECK (jsonb_typeof("audit_events"."safe_metadata") = 'object' and octet_length("audit_events"."safe_metadata"::text) <= 4096)
);
--> statement-breakpoint
CREATE TABLE "idempotency_records" (
	"actor_key" varchar(128) NOT NULL,
	"route_key" varchar(128) NOT NULL,
	"key" varchar(128) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"response_status" integer NOT NULL,
	"safe_response" jsonb,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "idempotency_records_actor_key_route_key_key_pk" PRIMARY KEY("actor_key","route_key","key"),
	CONSTRAINT "idempotency_response_status" CHECK ("idempotency_records"."response_status" in (200, 201, 202, 204)),
	CONSTRAINT "idempotency_safe_response_size" CHECK (octet_length("idempotency_records"."safe_response"::text) <= 512)
);
--> statement-breakpoint
CREATE TABLE "outbox_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" varchar(64) NOT NULL,
	"dedupe_key" varchar(160) NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "outbox_status" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_until" timestamp with time zone,
	"lease_token" uuid,
	"last_error_code" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_jobs_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "outbox_attempt_bounds" CHECK ("outbox_jobs"."max_attempts" between 1 and 25 and "outbox_jobs"."attempts" between 0 and "outbox_jobs"."max_attempts"),
	CONSTRAINT "outbox_lease_state" CHECK ((
    ("outbox_jobs"."status" = 'RUNNING' and "outbox_jobs"."lease_until" is not null and "outbox_jobs"."lease_token" is not null)
    or ("outbox_jobs"."status" <> 'RUNNING' and "outbox_jobs"."lease_until" is null and "outbox_jobs"."lease_token" is null)
  )),
	CONSTRAINT "outbox_payload_size" CHECK (jsonb_typeof("outbox_jobs"."payload") = 'object' and octet_length("outbox_jobs"."payload"::text) <= 4096)
);
--> statement-breakpoint
CREATE TABLE "rate_limit_windows" (
	"bucket_key" varchar(160) NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limit_windows_bucket_key_window_start_pk" PRIMARY KEY("bucket_key","window_start"),
	CONSTRAINT "rate_limit_count_positive" CHECK ("rate_limit_windows"."count" > 0),
	CONSTRAINT "rate_limit_expiry_after_start" CHECK ("rate_limit_windows"."expires_at" > "rate_limit_windows"."window_start")
);
--> statement-breakpoint
CREATE INDEX "audit_events_time_idx" ON "audit_events" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "audit_events_action_time_idx" ON "audit_events" USING btree ("action","created_at","id");--> statement-breakpoint
CREATE INDEX "audit_events_resource_time_idx" ON "audit_events" USING btree ("resource_type","created_at","id");--> statement-breakpoint
CREATE INDEX "audit_events_actor_idx" ON "audit_events" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "idempotency_records_expiry_idx" ON "idempotency_records" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "outbox_jobs_pending_idx" ON "outbox_jobs" USING btree ("kind","available_at","id") WHERE "outbox_jobs"."status" = 'PENDING';--> statement-breakpoint
CREATE INDEX "outbox_jobs_running_idx" ON "outbox_jobs" USING btree ("kind","lease_until","id") WHERE "outbox_jobs"."status" = 'RUNNING';--> statement-breakpoint
CREATE INDEX "rate_limit_windows_expiry_idx" ON "rate_limit_windows" USING btree ("expires_at");