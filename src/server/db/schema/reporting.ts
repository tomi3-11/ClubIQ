import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgEnum, pgTable, primaryKey, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { RichDocument } from "@/shared/contracts/rich-text";
import { cohorts, semesters } from "./admissions";
import { clubSessions } from "./curriculum";
import { users } from "./identity";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const changes = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer().notNull().default(1),
});

export const reportKind = pgEnum("report_kind", ["SESSION", "GENERAL"]);
export const reportVisibility = pgEnum("report_visibility", ["COHORT", "CLUB", "LEADERS"]);
export const reportRevisionState = pgEnum("report_revision_state", ["DRAFT", "PUBLISHED"]);
export const attendanceStatus = pgEnum("attendance_status", ["PRESENT", "ABSENT", "EXCUSED", "LATE"]);
export const filePurpose = pgEnum("file_purpose", ["REPORT_IMAGE", "STUDENT_REPORT", "CONTRACT_PDF"]);
export const fileResource = pgEnum("file_resource", ["report", "submission", "contract"]);
export const fileState = pgEnum("file_state", ["ALLOCATED", "QUARANTINED", "READY", "REJECTED", "DELETED"]);

export const reports = pgTable("reports", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  sessionId: uuid("session_id").unique().references(() => clubSessions.id, { onDelete: "restrict" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "restrict" }),
  semesterId: uuid("semester_id").references(() => semesters.id, { onDelete: "restrict" }),
  authorUserId: uuid("author_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  kind: reportKind().notNull(),
  visibility: reportVisibility().notNull().default("LEADERS"),
  currentPublishedRevisionId: uuid("current_published_revision_id").references((): AnyPgColumn => reportRevisions.id, { onDelete: "restrict" }),
  archivedAt: instant("archived_at"),
  ...changes(),
}, (t) => [
  index("reports_cohort_created_idx").on(t.cohortId, t.createdAt, t.id),
  index("reports_semester_created_idx").on(t.semesterId, t.createdAt, t.id),
  index("reports_created_idx").on(t.createdAt, t.id),
  index("reports_author_idx").on(t.authorUserId),
  index("reports_publication_idx").on(t.currentPublishedRevisionId),
  check("report_session_scope", sql`(${t.kind} = 'SESSION') = (${t.sessionId} is not null)`),
  check("report_cohort_scope", sql`${t.cohortId} is not null or (${t.visibility} <> 'COHORT' and ${t.kind} <> 'SESSION')`),
]);

export const reportRevisions = pgTable("report_revisions", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  reportId: uuid("report_id").notNull().references(() => reports.id, { onDelete: "restrict" }),
  revisionNumber: integer("revision_number").notNull(),
  state: reportRevisionState().notNull().default("DRAFT"),
  title: varchar({ length: 120 }).notNull(),
  summary: varchar({ length: 2000 }).notNull(),
  contentJson: jsonb("content_json").$type<RichDocument>().notNull(),
  authoredByUserId: uuid("authored_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  publishedAt: instant("published_at"),
  ...changes(),
}, (t) => [
  unique().on(t.reportId, t.revisionNumber),
  uniqueIndex("report_one_draft_idx").on(t.reportId).where(sql`${t.state} = 'DRAFT'`),
  index("report_revision_author_idx").on(t.authoredByUserId),
  check("report_revision_publication", sql`(${t.state} = 'PUBLISHED') = (${t.publishedAt} is not null)`),
  check("report_revision_number", sql`${t.revisionNumber} > 0`),
]);

export const files = pgTable("files", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  uploaderUserId: uuid("uploader_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  cohortId: uuid("cohort_id").references(() => cohorts.id, { onDelete: "restrict" }),
  purpose: filePurpose().notNull(),
  intendedResourceType: fileResource("intended_resource_type").notNull(),
  intendedResourceId: uuid("intended_resource_id").notNull(),
  storageKey: varchar("storage_key", { length: 180 }).notNull().unique(),
  safeOriginalName: varchar("safe_original_name", { length: 120 }).notNull(),
  mimeType: varchar("mime_type", { length: 80 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  contentHash: varchar("content_hash", { length: 64 }),
  state: fileState().notNull().default("ALLOCATED"),
  expiresAt: instant("expires_at"),
  tokenIssuedAt: instant("token_issued_at"),
  ...changes(),
}, (t) => [
  index("files_uploader_state_idx").on(t.uploaderUserId, t.state),
  index("files_cohort_state_idx").on(t.cohortId, t.state),
  index("files_resource_idx").on(t.intendedResourceType, t.intendedResourceId),
  index("files_expiry_idx").on(t.expiresAt),
  check("files_valid_scope", sql`(${t.purpose} = 'REPORT_IMAGE' and ${t.intendedResourceType} = 'report')
    or (${t.purpose} = 'STUDENT_REPORT' and ${t.intendedResourceType} = 'submission')
    or (${t.purpose} = 'CONTRACT_PDF' and ${t.intendedResourceType} = 'contract')`),
  check("files_valid_media", sql`${t.sizeBytes} > 0 and
    (case when ${t.purpose} = 'REPORT_IMAGE' then ${t.mimeType} in ('image/jpeg','image/png') and ${t.sizeBytes} <= 5242880
      else ${t.mimeType} = 'application/pdf' and ${t.sizeBytes} <= 10485760 end)`),
  check("files_ready_hash", sql`${t.state} <> 'READY' or ${t.contentHash} is not null`),
]);

export const reportRevisionFiles = pgTable("report_revision_files", {
  revisionId: uuid("revision_id").notNull().references(() => reportRevisions.id, { onDelete: "restrict" }),
  fileId: uuid("file_id").notNull().references(() => files.id, { onDelete: "restrict" }),
  altText: varchar("alt_text", { length: 400 }),
  position: integer().notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.revisionId, t.fileId] }),
  unique().on(t.revisionId, t.position),
  index("report_files_file_idx").on(t.fileId),
  check("report_file_position", sql`${t.position} > 0`),
]);

export const attendance = pgTable("attendance", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  sessionId: uuid("session_id").notNull().references(() => clubSessions.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: attendanceStatus().notNull(),
  recordedByUserId: uuid("recorded_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  note: varchar({ length: 1000 }),
  ...changes(),
}, (t) => [
  unique().on(t.sessionId, t.userId),
  index("attendance_user_created_idx").on(t.userId, t.createdAt, t.id),
  index("attendance_recorder_idx").on(t.recordedByUserId),
]);
