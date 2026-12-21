import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgEnum, pgTable, primaryKey, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";

import { users } from "./identity";
export * from "./identity";
export * from "./members";
export * from "./admissions";
export * from "./curriculum";
export * from "./reporting";
export * from "./assignments";
export * from "./evaluation";
export * from "./partners";

type JsonScalar = string | number | boolean | null;
export type AuditMetadata = Record<string, JsonScalar>;
export type JobPayload = Record<string, JsonScalar>;
export type IdempotencyResult = { id: string; status?: string };

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 80 }).notNull(),
  resourceType: varchar("resource_type", { length: 64 }).notNull(),
  resourceId: uuid("resource_id").notNull(),
  requestId: uuid("request_id").notNull(),
  safeMetadata: jsonb("safe_metadata").$type<AuditMetadata>().notNull().default({}),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (table) => [
  index("audit_events_time_idx").on(table.createdAt, table.id),
  index("audit_events_action_time_idx").on(table.action, table.createdAt, table.id),
  index("audit_events_resource_time_idx").on(table.resourceType, table.createdAt, table.id),
  index("audit_events_actor_idx").on(table.actorUserId),
  check("audit_metadata_size", sql`jsonb_typeof(${table.safeMetadata}) = 'object' and octet_length(${table.safeMetadata}::text) <= 4096`),
]);

export const idempotencyRecords = pgTable("idempotency_records", {
  actorKey: varchar("actor_key", { length: 128 }).notNull(),
  routeKey: varchar("route_key", { length: 128 }).notNull(),
  key: varchar("key", { length: 128 }).notNull(),
  requestHash: varchar("request_hash", { length: 64 }).notNull(),
  responseStatus: integer("response_status").notNull(),
  safeResponse: jsonb("safe_response").$type<IdempotencyResult>(),
  expiresAt: instant("expires_at").notNull(),
}, (table) => [
  primaryKey({ columns: [table.actorKey, table.routeKey, table.key] }),
  index("idempotency_records_expiry_idx").on(table.expiresAt),
  check("idempotency_response_status", sql`${table.responseStatus} in (200, 201, 202, 204)`),
  check("idempotency_safe_response_size", sql`octet_length(${table.safeResponse}::text) <= 512`),
]);

export const rateLimitWindows = pgTable("rate_limit_windows", {
  bucketKey: varchar("bucket_key", { length: 160 }).notNull(),
  windowStart: instant("window_start").notNull(),
  count: integer("count").notNull(),
  expiresAt: instant("expires_at").notNull(),
}, (table) => [
  primaryKey({ columns: [table.bucketKey, table.windowStart] }),
  index("rate_limit_windows_expiry_idx").on(table.expiresAt),
  check("rate_limit_count_positive", sql`${table.count} > 0`),
  check("rate_limit_expiry_after_start", sql`${table.expiresAt} > ${table.windowStart}`),
]);

export const jobStatus = pgEnum("outbox_status", ["PENDING", "RUNNING", "SUCCEEDED", "FAILED"]);

export const outboxJobs = pgTable("outbox_jobs", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  kind: varchar("kind", { length: 64 }).notNull(),
  dedupeKey: varchar("dedupe_key", { length: 160 }).notNull(),
  payload: jsonb("payload").$type<JobPayload>().notNull(),
  status: jobStatus("status").notNull().default("PENDING"),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  availableAt: instant("available_at").notNull().defaultNow(),
  leaseUntil: instant("lease_until"),
  leaseToken: uuid("lease_token"),
  lastErrorCode: varchar("last_error_code", { length: 64 }),
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
}, (table) => [
  unique("outbox_jobs_dedupe_key_unique").on(table.dedupeKey),
  index("outbox_jobs_pending_idx").on(table.kind, table.availableAt, table.id).where(sql`${table.status} = 'PENDING'`),
  index("outbox_jobs_running_idx").on(table.kind, table.leaseUntil, table.id).where(sql`${table.status} = 'RUNNING'`),
  check("outbox_attempt_bounds", sql`${table.maxAttempts} between 1 and 25 and ${table.attempts} between 0 and ${table.maxAttempts}`),
  check("outbox_lease_state", sql`(
    (${table.status} = 'RUNNING' and ${table.leaseUntil} is not null and ${table.leaseToken} is not null)
    or (${table.status} <> 'RUNNING' and ${table.leaseUntil} is null and ${table.leaseToken} is null)
  )`),
  check("outbox_payload_size", sql`jsonb_typeof(${table.payload}) = 'object' and octet_length(${table.payload}::text) <= 4096`),
]);
