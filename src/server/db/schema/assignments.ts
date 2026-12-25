import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";
import type { RichDocument } from "@/shared/contracts/rich-text";
import type { LineComment } from "@/shared/contracts/code-review";
import { clubSessions } from "./curriculum";
import { users } from "./identity";
import { files } from "./reporting";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const changes = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer().notNull().default(1),
});

export const languages = ["javascript", "python", "cpp"] as const;
export type Language = typeof languages[number];
export type Deliverable = "code" | "text" | "pdf" | "repository";
export type Rubric = { criteria: { title: string; description: string; maxPoints?: number }[] };
export type PublicExample = { input: string; expectedOutput: string; label?: string };

export const codeLanguage = pgEnum("code_language", languages);
export const assignmentLifecycle = pgEnum("assignment_lifecycle", ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"]);
export const assignmentRevisionState = pgEnum("assignment_revision_state", ["DRAFT", "PUBLISHED"]);
export const assignmentKind = pgEnum("assignment_kind", ["CODE", "REPORT", "PROJECT"]);
export const submissionStatus = pgEnum("submission_status", ["DRAFT", "SUBMITTED", "EVALUATING", "REVIEW_PENDING", "GRADED", "EVALUATION_FAILED"]);

export const assignments = pgTable("assignments", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  sessionId: uuid("session_id").notNull().references(() => clubSessions.id, { onDelete: "restrict" }),
  title: varchar({ length: 120 }).notNull(),
  lifecycle: assignmentLifecycle().notNull().default("DRAFT"),
  publishAt: instant("publish_at"),
  dueAt: instant("due_at"),
  allowLate: boolean("allow_late").notNull().default(false),
  maxAttempts: integer("max_attempts"),
  currentRevisionId: uuid("current_revision_id").references((): AnyPgColumn => assignmentRevisions.id, { onDelete: "restrict" }),
  ...changes(),
}, (t) => [
  index("assignments_session_created_idx").on(t.sessionId, t.createdAt, t.id),
  index("assignments_revision_idx").on(t.currentRevisionId),
  check("assignments_attempts", sql`${t.maxAttempts} > 0`),
  check("assignment_dates", sql`${t.publishAt} is null or ${t.dueAt} is null or ${t.publishAt} <= ${t.dueAt}`),
]);

export const assignmentRevisions = pgTable("assignment_revisions", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "restrict" }),
  revisionNumber: integer("revision_number").notNull(),
  state: assignmentRevisionState().notNull().default("DRAFT"),
  kind: assignmentKind().notNull(),
  title: varchar("title_snapshot", { length: 120 }).notNull(),
  instructionsJson: jsonb("instructions_json").$type<RichDocument>().notNull(),
  rubricJson: jsonb("rubric_json").$type<Rubric>(),
  allowedLanguages: jsonb("allowed_languages").$type<Language[]>().notNull().default([]),
  starterSources: jsonb("starter_sources").$type<Partial<Record<Language, string>>>().notNull().default({}),
  publicExamples: jsonb("public_examples").$type<PublicExample[]>().notNull().default([]),
  requiredDeliverables: jsonb("required_deliverables").$type<Deliverable[]>().notNull(),
  maxScore: integer("max_score").notNull(),
  publishedAt: instant("published_at"),
  ...changes(),
}, (t) => [
  unique().on(t.assignmentId, t.revisionNumber),
  unique().on(t.id, t.assignmentId),
  uniqueIndex("assignment_one_draft_idx").on(t.assignmentId).where(sql`${t.state} = 'DRAFT'`),
  check("assignment_revision_numbers", sql`${t.revisionNumber} > 0 and ${t.maxScore} > 0`),
  check("assignment_revision_published", sql`(${t.state} = 'PUBLISHED') = (${t.publishedAt} is not null)`),
]);

export const submissions = pgTable("submissions", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  assignmentId: uuid("assignment_id").notNull(),
  revisionId: uuid("assignment_revision_id").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  attemptNumber: integer("attempt_number").notNull(),
  status: submissionStatus().notNull().default("DRAFT"),
  language: codeLanguage(),
  sourceCode: text("source_code"),
  writtenResponse: text("written_response"),
  repositoryUrl: varchar("repository_url", { length: 1024 }),
  submittedAt: instant("submitted_at"),
  isLate: boolean("is_late").notNull().default(false),
  finalScore: integer("final_score"),
  feedback: varchar({ length: 4000 }),
  gradedAt: instant("graded_at"),
  ...changes(),
}, (t) => [
  unique().on(t.assignmentId, t.userId, t.attemptNumber),
  uniqueIndex("submission_one_draft_idx").on(t.assignmentId, t.userId).where(sql`${t.status} = 'DRAFT'`),
  foreignKey({ columns: [t.revisionId, t.assignmentId], foreignColumns: [assignmentRevisions.id, assignmentRevisions.assignmentId], name: "submission_revision_fk" }).onDelete("restrict"),
  index("submissions_revision_idx").on(t.revisionId, t.assignmentId),
  index("submissions_user_assignment_idx").on(t.userId, t.assignmentId),
  index("submissions_assignment_created_idx").on(t.assignmentId, t.createdAt, t.id),
  check("submission_attempts_scores", sql`${t.attemptNumber} > 0 and (${t.finalScore} is null or ${t.finalScore} >= 0)`),
  check("submission_finalized", sql`(${t.status} = 'DRAFT') = (${t.submittedAt} is null)`),
  check("submission_code_size", sql`octet_length(${t.sourceCode}) <= 65536 and octet_length(${t.writtenResponse}) <= 32768`),
]);

export const submissionFiles = pgTable("submission_files", {
  submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "restrict" }),
  fileId: uuid("file_id").primaryKey().references(() => files.id, { onDelete: "restrict" }),
  attachedAt: instant("attached_at").notNull().defaultNow(),
}, (t) => [index("submission_files_submission_idx").on(t.submissionId)]);

export const submissionReviews = pgTable("submission_reviews", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id, { onDelete: "restrict" }),
  reviewerUserId: uuid("reviewer_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  reviewerName: varchar("reviewer_name", { length: 100 }),
  lineComments: jsonb("line_comments").$type<LineComment[]>().notNull().default([]),
  score: integer().notNull(),
  feedback: varchar({ length: 4000 }).notNull(),
  overrideReason: varchar("override_reason", { length: 1000 }),
  createdAt: instant("created_at").notNull().defaultNow(),
}, (t) => [
  index("submission_reviews_submission_idx").on(t.submissionId, t.createdAt, t.id),
  index("submission_reviews_reviewer_idx").on(t.reviewerUserId),
  check("submission_review_nonnegative", sql`${t.score} >= 0`),
]);
