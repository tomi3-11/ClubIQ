import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, primaryKey, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  name: varchar("display_name", { length: 100 }).notNull(),
  email: varchar("normalized_email", { length: 254 }).notNull().unique(),
  emailVerified: instant("email_verified_at").notNull(),
  image: text("image"),
  disabledAt: instant("disabled_at"),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer("version").notNull().default(1),
}, (t) => [
  check("users_email_canonical", sql`${t.email} = lower(btrim(${t.email}))`),
]);

export const accounts = pgTable("accounts", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  type: text("type").notNull(),
  provider: text("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  refresh_token: text("refresh_token"),
  access_token: text("access_token"),
  expires_at: integer("expires_at"),
  token_type: text("token_type"),
  scope: text("scope"),
  id_token: text("id_token"),
  session_state: text("session_state"),
}, (t) => [
  primaryKey({ columns: [t.provider, t.providerAccountId] }),
  index("accounts_user_idx").on(t.userId),
  check("accounts_no_tokens", sql`${t.refresh_token} is null and ${t.access_token} is null and ${t.id_token} is null`),
]);

export const sessions = pgTable("sessions", {
  sessionToken: varchar("session_token", { length: 64 }).primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  expires: instant("expires_at").notNull(),
  authenticatedAt: instant("authenticated_at"),
}, (t) => [
  index("sessions_user_idx").on(t.userId),
  index("sessions_expiry_idx").on(t.expires),
]);

export const verificationTokens = pgTable("verification_tokens", {
  identifier: varchar("identifier", { length: 254 }).notNull(),
  token: varchar("token_hash", { length: 64 }).notNull(),
  expires: instant("expires_at").notNull(),
}, (t) => [
  primaryKey({ columns: [t.identifier, t.token] }),
  index("verification_tokens_expiry_idx").on(t.expires),
]);

export const emailUsage = pgTable("email_usage", {
  period: varchar("period", { length: 10 }).primaryKey(),
  count: integer("count").notNull(),
  nonAuthCount: integer("non_auth_count").notNull(),
}, (t) => [
  check("email_usage_counts", sql`${t.count} > 0 and ${t.nonAuthCount} between 0 and ${t.count}`),
]);
