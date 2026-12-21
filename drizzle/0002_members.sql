CREATE TYPE "public"."email_delivery_state" AS ENUM('QUEUED', 'SENDING', 'SENT', 'FAILED', 'DEFERRED');--> statement-breakpoint
CREATE TYPE "public"."member_invite_status" AS ENUM('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('MEMBER', 'LEADER');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('ACTIVE', 'SUSPENDED', 'REMOVED');--> statement-breakpoint
CREATE TABLE "club_memberships" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"role" "member_role" DEFAULT 'MEMBER' NOT NULL,
	"status" "membership_status" DEFAULT 'ACTIVE' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "club_membership_removed_at" CHECK (("club_memberships"."status" = 'REMOVED') = ("club_memberships"."removed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "email_deliveries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" varchar(64) NOT NULL,
	"recipient_user_id" uuid,
	"recipient_email" varchar(254) NOT NULL,
	"dedupe_key" varchar(160) NOT NULL,
	"provider_message_id" text,
	"state" "email_delivery_state" DEFAULT 'QUEUED' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"first_attempt_at" timestamp with time zone,
	"next_attempt_at" timestamp with time zone,
	"last_error_code" varchar(64),
	"encrypted_token" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_deliveries_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "email_deliveries_attempts" CHECK ("email_deliveries"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "member_invites" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email_normalized" varchar(254) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"status" "member_invite_status" DEFAULT 'PENDING' NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"accepted_by_user_id" uuid,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "member_invites_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "member_invite_accepted" CHECK (("member_invites"."status" = 'ACCEPTED') = ("member_invites"."accepted_at" is not null and "member_invites"."accepted_by_user_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_deliveries" ADD CONSTRAINT "email_deliveries_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invites" ADD CONSTRAINT "member_invites_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invites" ADD CONSTRAINT "member_invites_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_memberships_status_role_idx" ON "club_memberships" USING btree ("status","role","user_id");--> statement-breakpoint
CREATE INDEX "club_memberships_changed_by_idx" ON "club_memberships" USING btree ("changed_by_user_id");--> statement-breakpoint
CREATE INDEX "email_deliveries_recipient_idx" ON "email_deliveries" USING btree ("recipient_user_id");--> statement-breakpoint
CREATE INDEX "email_deliveries_retry_idx" ON "email_deliveries" USING btree ("state","next_attempt_at");--> statement-breakpoint
CREATE UNIQUE INDEX "member_invites_pending_email_uidx" ON "member_invites" USING btree ("email_normalized") WHERE "member_invites"."status" = 'PENDING';--> statement-breakpoint
CREATE INDEX "member_invites_email_idx" ON "member_invites" USING btree ("email_normalized");--> statement-breakpoint
CREATE INDEX "member_invites_status_time_idx" ON "member_invites" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "member_invites_time_idx" ON "member_invites" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "member_invites_invited_by_idx" ON "member_invites" USING btree ("invited_by_user_id");--> statement-breakpoint
CREATE INDEX "member_invites_accepted_by_idx" ON "member_invites" USING btree ("accepted_by_user_id");