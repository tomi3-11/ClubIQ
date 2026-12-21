import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid, varchar, type AnyPgColumn } from "drizzle-orm/pg-core";
import { assignmentRevisions, codeLanguage, submissions } from "./assignments";
import { users } from "./identity";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const changes = () => ({
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
  version: integer().notNull().default(1),
});

export const testVisibility = pgEnum("test_visibility", ["SAMPLE", "HIDDEN"]);
export const evaluationKind = pgEnum("evaluation_kind", ["PRACTICE", "FINAL"]);
export const evaluationState = pgEnum("evaluation_state", ["QUEUED", "RUNNING", "COMPLETED", "FAILED", "CANCELLED"]);
export const caseState = pgEnum("evaluation_case_state", [
  "PENDING", "DISPATCHING", "SUBMITTED", "PASSED", "WRONG_ANSWER", "COMPILE_ERROR", "RUNTIME_ERROR",
  "TIME_LIMIT", "MEMORY_LIMIT", "OUTPUT_LIMIT", "SYSTEM_ERROR",
]);

export const evaluationTestCases = pgTable("evaluation_test_cases", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  revisionId: uuid("assignment_revision_id").notNull().references(() => assignmentRevisions.id, { onDelete: "restrict" }),
  position: integer().notNull(),
  visibility: testVisibility().notNull(),
  input: text("input_text").notNull(),
  expectedOutput: text("expected_output").notNull(),
  weight: integer().notNull(),
  label: varchar({ length: 120 }),
  ...changes(),
}, (t) => [
  unique().on(t.revisionId, t.position),
  check("evaluation_test_position_weight", sql`${t.position} between 1 and 20 and ${t.weight} > 0`),
  check("evaluation_test_byte_limits", sql`octet_length(${t.input}) <= 16384 and octet_length(${t.expectedOutput}) <= 16384`),
]);

export const evaluations = pgTable("evaluations", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  revisionId: uuid("assignment_revision_id").notNull().references(() => assignmentRevisions.id, { onDelete: "restrict" }),
  submissionId: uuid("submission_id").references(() => submissions.id, { onDelete: "restrict" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  kind: evaluationKind().notNull(),
  language: codeLanguage().notNull(),
  sourceSnapshot: text("source_snapshot").notNull(),
  customInput: text("custom_input"),
  state: evaluationState().notNull().default("QUEUED"),
  resultScore: integer("result_score"),
  startedAt: instant("started_at"),
  completedAt: instant("completed_at"),
  failureCode: varchar("failure_code", { length: 64 }),
  retryReason: varchar("retry_reason", { length: 1000 }),
  retryOfId: uuid("retry_of_id").references((): AnyPgColumn => evaluations.id, { onDelete: "restrict" }),
  ...changes(),
}, (t) => [
  uniqueIndex("evaluation_one_active_final_idx").on(t.submissionId)
    .where(sql`${t.kind} = 'FINAL' and ${t.state} in ('QUEUED','RUNNING')`),
  uniqueIndex("evaluation_one_direct_retry_idx").on(t.retryOfId),
  index("evaluations_submission_created_idx").on(t.submissionId, t.createdAt, t.id),
  index("evaluations_state_age_idx").on(t.state, t.createdAt),
  index("evaluations_user_state_idx").on(t.userId, t.state),
  index("evaluations_revision_idx").on(t.revisionId),
  check("evaluation_source_limits", sql`octet_length(${t.sourceSnapshot}) between 1 and 65536 and octet_length(${t.customInput}) <= 16384`),
  check("evaluation_final_has_submission", sql`${t.kind} <> 'FINAL' or (${t.submissionId} is not null and ${t.customInput} is null)`),
]);

export const evaluationCaseRuns = pgTable("evaluation_case_runs", {
  id: uuid().primaryKey().$defaultFn(randomUUID),
  evaluationId: uuid("evaluation_id").notNull().references(() => evaluations.id, { onDelete: "restrict" }),
  testCaseId: uuid("test_case_id").references(() => evaluationTestCases.id, { onDelete: "restrict" }),
  position: integer().notNull(),
  providerToken: varchar("provider_token", { length: 128 }).unique(),
  state: caseState().notNull().default("PENDING"),
  stdout: text(),
  safeStderr: text("safe_stderr"),
  cpuMs: integer("cpu_ms"),
  memoryKib: integer("memory_kib"),
  dispatchStartedAt: instant("dispatch_started_at"),
  polls: integer().notNull().default(0),
  completedAt: instant("completed_at"),
  failureCode: varchar("failure_code", { length: 64 }),
  ...changes(),
}, (t) => [
  unique().on(t.evaluationId, t.position),
  index("evaluation_case_test_idx").on(t.testCaseId),
  index("evaluation_case_dispatch_state_idx").on(t.state),
  check("evaluation_case_valid_numbers", sql`${t.position} between 1 and 20 and ${t.polls} >= 0`),
  check("evaluation_case_output_limits", sql`octet_length(${t.stdout}) <= 65536 and octet_length(${t.safeStderr}) <= 8192`),
]);
