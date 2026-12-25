import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { withIdempotency } from "@/server/db/idempotency";
import { consumeRateLimit } from "@/server/db/rate-limit";
import { evaluationCaseRuns, evaluations, evaluationTestCases, outboxJobs, submissions } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import type { ExecutionLimits } from "@/server/integrations/evaluator/judge0";
import { dispatchQueuedJob, type JobHandlers } from "@/server/jobs/drain";
import { enqueueJob } from "@/server/jobs/outbox";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import { version, type PageFilter } from "@/server/modules/admissions/input";
import { assignmentScope, lockOwnDraft, lockWork, requireActiveEnrolment, requireAssignedAccess, submissionById } from "@/server/modules/assignments/access";
import { language, source } from "@/server/modules/assignments/input";
import { assignmentRevision, type AssignmentRevision } from "@/server/modules/assignments/service";
import type { Submission } from "@/server/modules/assignments/submissions";
import { casesForRevision, caseText } from "./test-cases";

export const runInput = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("SAMPLE"), language, sourceOverride: source.optional() }),
  z.strictObject({ mode: z.literal("CUSTOM"), language, sourceOverride: source.optional(), stdin: caseText }),
]);
export const retryInput = z.strictObject({ version, reason: z.string().trim().min(1).max(1000) });
export const manualReviewOnly = () => new ApiError("UNAVAILABLE", "Code evaluation is manual only. A club leader reviews submitted code.");
export const caseJobKind = "evaluation.case";
const caseKey = (id: string) => `evaluation-case-${id}`;
export const activeEvaluations = ["QUEUED", "RUNNING"] as const;
export const activeCases = ["PENDING", "DISPATCHING", "SUBMITTED"] as const;
const missingEvaluation = () => new ApiError("NOT_FOUND", "The evaluation was not found.");

type Evaluation = typeof evaluations.$inferSelect;

function evaluationDto(row: Evaluation) {
  return {
    id: row.id, submissionId: row.submissionId, revisionId: row.revisionId, kind: row.kind, language: row.language,
    state: row.state, score: row.kind === "FINAL" ? row.resultScore : null, retryOfId: row.retryOfId,
    startedAt: row.startedAt?.toISOString() ?? null, completedAt: row.completedAt?.toISOString() ?? null,
    failureCode: row.failureCode, createdAt: row.createdAt.toISOString(),
  };
}

async function queueEvaluation(
  tx: Transaction, submission: Submission, revision: AssignmentRevision, options: {
    language: NonNullable<Submission["language"]>; code: string; kind: Evaluation["kind"]; input?: string; retry?: string; retryReason?: string;
  }, limits: ExecutionLimits,
) {
  if (revision.kind !== "CODE" || !revision.allowedLanguages.includes(options.language) || !options.code.trim()) {
    throw new ApiError("VALIDATION_ERROR", "Provide source code in an allowed language.");
  }
  const tests = options.input !== undefined ? [null] : (await casesForRevision(tx, revision.id))
    .filter((item) => options.kind === "FINAL" || item.visibility === "SAMPLE");
  if (!tests.length || (options.kind === "FINAL" &&
      (!tests.some((entry) => entry?.visibility === "SAMPLE") || !tests.some((entry) => entry?.visibility === "HIDDEN")))) {
    throw new ApiError("UNAVAILABLE", "The assignment’s evaluation tests are unavailable.");
  }
  const [current] = await tx.select({ count: count() }).from(evaluations).where(and(
    eq(evaluations.userId, submission.userId), inArray(evaluations.state, activeEvaluations),
  ));
  if (current.count >= 2) {
    throw new ApiError("RATE_LIMITED", "Two evaluations are already active for this student.", { headers: { "Retry-After": "10" } });
  }
  await consumeRateLimit(tx, { bucketKey: "evaluation:global", limit: limits.day, windowSeconds: 86400, cost: tests.length });
  const [row] = await tx.insert(evaluations).values({
    revisionId: revision.id, submissionId: submission.id, userId: submission.userId, kind: options.kind,
    language: options.language, sourceSnapshot: options.code, customInput: options.input, retryOfId: options.retry, retryReason: options.retryReason,
  }).returning();
  const cases = await tx.insert(evaluationCaseRuns).values(tests.map((test, index) => ({
    evaluationId: row.id, testCaseId: test?.id, position: test?.position ?? index + 1,
  }))).returning({ id: evaluationCaseRuns.id });
  for (const item of cases) await enqueueJob(tx, {
    kind: caseJobKind, dedupeKey: caseKey(item.id), payload: { id: item.id }, maxAttempts: 4,
  });
  return row;
}

export async function startPractice(
  db: Database, access: Access, id: string, input: z.output<typeof runInput>, requestId: string, limits: ExecutionLimits,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "member");
    const { row, revision } = await lockOwnDraft(tx, actor.userId, id);
    await consumeRateLimit(tx, { bucketKey: `evaluation:practice:${actor.userId}`, limit: 5, windowSeconds: 600 });
    const run = await queueEvaluation(tx, row, revision, {
      kind: "PRACTICE", language: input.language, code: input.sourceOverride ?? row.sourceCode ?? "",
      input: input.mode === "CUSTOM" ? input.stdin : undefined,
    }, limits);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "evaluation.practice", resourceType: "evaluation", resourceId: run.id,
      requestId, safeMetadata: { submissionId: id, mode: input.mode },
    });
    return evaluationDto(run);
  });
}

export async function queueFinal(
  tx: Transaction, row: Submission, revision: AssignmentRevision, requestId: string, limits: ExecutionLimits,
) {
  if (!row.language || !row.sourceCode) throw new ApiError("VALIDATION_ERROR", "Final code and language are required.");
  await consumeRateLimit(tx, { bucketKey: `evaluation:final:${row.userId}`, limit: 3, windowSeconds: 600 });
  const evaluation = await queueEvaluation(tx, row, revision, { kind: "FINAL", language: row.language, code: row.sourceCode }, limits);
  await recordAuditEvent(tx, {
    actorUserId: row.userId, action: "evaluation.final", resourceType: "evaluation", resourceId: evaluation.id,
    requestId, safeMetadata: { submissionId: row.id },
  });
  return evaluation;
}

async function evaluationRow(db: Database | Transaction, id: string) {
  const [row] = await db.select().from(evaluations).where(eq(evaluations.id, id));
  if (!row || !row.submissionId) throw missingEvaluation();
  return { ...row, submissionId: row.submissionId };
}

export async function getEvaluation(db: Database, access: Access, id: string) {
  const row = await evaluationRow(db, id);
  const submission = await submissionById(db, row.submissionId);
  await requireAssignedAccess(access, await assignmentScope(db, submission.assignmentId), row.userId);
  const cases = await db.select({
    run: evaluationCaseRuns, visibility: evaluationTestCases.visibility, label: evaluationTestCases.label,
  }).from(evaluationCaseRuns).leftJoin(evaluationTestCases, eq(evaluationTestCases.id, evaluationCaseRuns.testCaseId))
    .where(eq(evaluationCaseRuns.evaluationId, id)).orderBy(asc(evaluationCaseRuns.position));
  const hidden = cases.filter(({ visibility }) => visibility === "HIDDEN");
  return {
    ...evaluationDto(row),
    cases: cases.filter(({ visibility }) => visibility !== "HIDDEN").map(({ run, label, visibility }, index) => ({
      index: index + 1, label, type: visibility ?? "CUSTOM", state: run.state,
      stdout: run.stdout, stderr: run.safeStderr, cpuMs: run.cpuMs, memoryKib: run.memoryKib,
    })),
    hidden: { total: hidden.length, passed: hidden.filter(({ run }) => run.state === "PASSED").length,
      systemsFailed: hidden.filter(({ run }) => run.state === "SYSTEM_ERROR").length },
  };
}

export async function listEvaluations(db: Database, access: Access, submissionId: string, filter: PageFilter & { kind?: Evaluation["kind"] }) {
  const submission = await submissionById(db, submissionId);
  await requireAssignedAccess(access, await assignmentScope(db, submission.assignmentId), submission.userId);
  const t = evaluations;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t }).from(t).where(and(
    eq(t.submissionId, submissionId), filter.kind ? eq(t.kind, filter.kind) : undefined, beforeCursor(t.createdAt, t.id, filter.after),
  )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row }) => evaluationDto(row)), nextCursor };
}

export async function authorizeRefresh(db: Database, access: Access, id: string) {
  const row = await evaluationRow(db, id);
  const submission = await submissionById(db, row.submissionId);
  const scope = await assignmentScope(db, submission.assignmentId);
  await requireAssignedAccess(access, scope, row.userId);
  const member = await access.policy().requireMember();
  await db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, member.role === "LEADER" ? "leader" : "member");
    if (member.role !== "LEADER") {
      if (actor.userId !== row.userId) throw missingEvaluation();
      await requireActiveEnrolment(tx, actor.userId, scope.cohortId);
    }
    await consumeRateLimit(tx, { bucketKey: `evaluation:refresh:${actor.userId}`, limit: 30, windowSeconds: 60 });
  });
}

export async function dispatchEvaluation(db: Database, handlers: JobHandlers, id: string) {
  const { rows } = await db.execute<{ id: string }>(sql`
    select run.id from ${evaluationCaseRuns} run
    join ${outboxJobs} job on job.dedupe_key = 'evaluation-case-' || run.id::text
    where run.evaluation_id = ${id}
      and ((job.status = 'PENDING' and job.available_at <= statement_timestamp())
        or (job.status = 'RUNNING' and job.lease_until <= statement_timestamp()))
    order by case when job.status = 'PENDING' then job.available_at else job.lease_until end, run.position
    limit 3
  `);
  await Promise.all(rows.map(({ id }) => dispatchQueuedJob(db, handlers, caseJobKind, caseKey(id))));
}

export async function retryFinal(
  db: Database, access: Access, submissionId: string, input: z.output<typeof retryInput>, key: string, requestId: string,
  limits: ExecutionLimits,
) {
  const leader = await access.policy().requireLeader();
  const observed = await submissionById(db, submissionId);
  const result = await withIdempotency(db, { actorKey: leader.userId, routeKey: `evaluation.retry:${submissionId}`, key, payload: input },
    (tx) => access.authorizeWrite(tx, "leader", false, observed.userId), async (tx) => {
      await lockWork(tx, observed.assignmentId);
      const [row] = await tx.select().from(submissions).where(eq(submissions.id, submissionId)).for("no key update");
      if (row.version !== input.version) throw staleRecord();
      if (row.status !== "EVALUATION_FAILED") throw new ApiError("CONFLICT", "Only failed final evaluations may be retried.");
      const [prior] = await tx.select().from(evaluations).where(and(
        eq(evaluations.submissionId, row.id), eq(evaluations.kind, "FINAL"), eq(evaluations.state, "FAILED"),
      )).orderBy(desc(evaluations.createdAt), desc(evaluations.id)).limit(1);
      if (!prior) throw missingEvaluation();
      const revision = await assignmentRevision(tx, row.revisionId);
      const run = await queueEvaluation(tx, row, revision, {
        kind: "FINAL", code: prior.sourceSnapshot, language: prior.language, retry: prior.id, retryReason: input.reason,
      }, limits);
      await tx.update(submissions).set({
        status: "EVALUATING", version: row.version + 1, updatedAt: databaseNow,
      }).where(eq(submissions.id, row.id));
      await recordAuditEvent(tx, {
        actorUserId: leader.userId, action: "evaluation.retry", resourceType: "evaluation", resourceId: run.id, requestId,
        safeMetadata: { submissionId, previousEvaluationId: prior.id, reasonRecorded: Boolean(input.reason) },
      });
      return { status: 202, data: { id: run.id, status: run.state } };
    });
  return evaluationDto(await evaluationRow(db, result.data!.id));
}

export async function latestFinalEvaluation(db: Database, submissionId: string) {
  const [row] = await db.select().from(evaluations).where(and(
    eq(evaluations.submissionId, submissionId), eq(evaluations.kind, "FINAL"),
  )).orderBy(desc(evaluations.createdAt), desc(evaluations.id)).limit(1);
  return row ? evaluationDto(row) : null;
}
