import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./identity";

const instant = (name: string) => timestamp(name, { withTimezone: true });
export const memberRole = pgEnum("member_role", ["MEMBER", "LEADER"]);
export const membershipStatus = pgEnum("membership_status", ["ACTIVE", "SUSPENDED", "REMOVED"]);
export const inviteStatus = pgEnum("member_invite_status", ["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"]);
export const deliveryState = pgEnum("email_delivery_state", ["QUEUED", "SENDING", "SENT", "FAILED", "DEFERRED"]);

export const clubMemberships = pgTable("club_memberships", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "restrict" }),
  role: memberRole().notNull().default("MEMBER"),
  status: membershipStatus().notNull().default("ACTIVE"),
  joinedAt: instant("joined_at").notNull().defaultNow(),
  changedByUserId: uuid("changed_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  removedAt: instant("removed_at"),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer("version").notNull().default(1),
}, (t) => [
  index("club_memberships_status_role_idx").on(t.status, t.role, t.userId),
  index("club_memberships_changed_by_idx").on(t.changedByUserId),
  check("club_membership_removed_at", sql`(${t.status} = 'REMOVED') = (${t.removedAt} is not null)`),
]);

export const memberInvites = pgTable("member_invites", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  emailNormalized: varchar("email_normalized", { length: 254 }).notNull(),
  expiresAt: instant("expires_at").notNull(),
  tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
  status: inviteStatus().notNull().default("PENDING"),
  invitedByUserId: uuid("invited_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  acceptedByUserId: uuid("accepted_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  acceptedAt: instant("accepted_at"),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer("version").notNull().default(1),
}, (t) => [
  uniqueIndex("member_invites_pending_email_uidx").on(t.emailNormalized).where(sql`${t.status} = 'PENDING'`),
  index("member_invites_email_idx").on(t.emailNormalized),
  index("member_invites_status_time_idx").on(t.status, t.createdAt, t.id),
  index("member_invites_time_idx").on(t.createdAt, t.id),
  index("member_invites_invited_by_idx").on(t.invitedByUserId),
  index("member_invites_accepted_by_idx").on(t.acceptedByUserId),
  check("member_invite_accepted", sql`(${t.status} = 'ACCEPTED') = (${t.acceptedAt} is not null and ${t.acceptedByUserId} is not null)`),
]);

export const emailDeliveries = pgTable("email_deliveries", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  kind: varchar("kind", { length: 64 }).notNull(),
  recipientUserId: uuid("recipient_user_id").references(() => users.id, { onDelete: "restrict" }),
  recipientEmail: varchar("recipient_email", { length: 254 }).notNull(),
  dedupeKey: varchar("dedupe_key", { length: 160 }).notNull().unique(),
  providerMessageId: text("provider_message_id"),
  state: deliveryState().notNull().default("QUEUED"),
  attempts: integer("attempts").notNull().default(0),
  firstAttemptAt: instant("first_attempt_at"),
  nextAttemptAt: instant("next_attempt_at"),
  lastErrorCode: varchar("last_error_code", { length: 64 }),
  // Only invitation deliveries need an encrypted one-use token.
  encryptedToken: text("encrypted_token"),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
}, (t) => [
  index("email_deliveries_recipient_idx").on(t.recipientUserId),
  index("email_deliveries_retry_idx").on(t.state, t.nextAttemptAt),
  check("email_deliveries_attempts", sql`${t.attempts} >= 0`),
]);
