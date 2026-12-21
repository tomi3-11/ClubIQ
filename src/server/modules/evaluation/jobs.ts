import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, exists, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { assignmentRevisions, evaluationCaseRuns, evaluations, evaluationTestCases, outboxJobs, submissions } from "@/server/db/schema";
import { ProviderError, type Evaluator, type ExecutionLimits, type ExecutionResult } from "@/server/integrations/evaluator/judge0";
import { currentLease, type JobClaim } from "@/server/jobs/outbox";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import { activeCases, activeEvaluations } from "./service";

const payload = z.strictObject({ id: z.uuid() });
const cutoff = 15 * 60;
type CaseState = typeof evaluationCaseRuns.$inferSelect["state"];

export function comparableOutput(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/[\t \f\v]+$/gm, "").replace(/\n+$/, "");
}

function safeOutput(value: string | undefined, maxBytes: number) {
  if (value === undefined) return null;
  const bytes = Buffer.from(value.replace(/\p{Cc}/gu, (char) => ["\t", "\n", "\r"].includes(char) ? char : ""), "utf8");
  return new TextDecoder().decode(bytes.subarray(0, maxBytes), { stream: true });
}

async function settle(db: Database, evaluationId: string) {
  await db.transaction(async (tx) => {
    const [evaluation] = await tx.select().from(evaluations).where(eq(evaluations.id, evaluationId)).for("no key update");
    if (!evaluation || !activeEvaluations.some((state) => state === evaluation.state)) return;
    const cases = await tx.select({ state: evaluationCaseRuns.state, weight: evaluationTestCases.weight })
      .from(evaluationCaseRuns).leftJoin(evaluationTestCases, eq(evaluationTestCases.id, evaluationCaseRuns.testCaseId))
      .where(eq(evaluationCaseRuns.evaluationId, evaluationId));
    if (!cases.length || cases.some(({ state }) => activeCases.some((open) => open === state))) return;
    const [revision] = await tx.select({ max: assignmentRevisions.maxScore }).from(assignmentRevisions)
      .where(eq(assignmentRevisions.id, evaluation.revisionId));
    let failure = cases.some(({ state }) => state === "SYSTEM_ERROR");
    let score: number | null = null;
    if (evaluation.kind === "FINAL" && !failure) {
      const total = cases.reduce((acc, item) => acc + (item.weight ?? 0), 0);
      const passed = cases.reduce((acc, item) => acc + (item.state === "PASSED" ? item.weight ?? 0 : 0), 0);
      if (total <= 0 || !revision) failure = true;
      else score = Math.round(revision.max * passed / total);
    }
    await tx.update(evaluations).set({
      state: failure ? "FAILED" : "COMPLETED", resultScore: score, completedAt: databaseNow, updatedAt: databaseNow,
      failureCode: failure ? "EVALUATOR_SYSTEM_ERROR" : null, version: evaluation.version + 1,
    }).where(eq(evaluations.id, evaluation.id));
    if (evaluation.kind === "FINAL" && evaluation.submissionId) {
      await tx.update(submissions).set({
        status: failure ? "EVALUATION_FAILED" : "GRADED", finalScore: score,
        gradedAt: failure ? null : databaseNow, updatedAt: databaseNow, version: sql`${submissions.version} + 1`,
      }).where(and(eq(submissions.id, evaluation.submissionId), eq(submissions.status, "EVALUATING")));
    }
    await recordAuditEvent(tx, {
      action: failure ? "evaluation.failed" : "evaluation.complete", resourceType: "evaluation", resourceId: evaluation.id,
      requestId: randomUUID(), safeMetadata: { submissionId: evaluation.submissionId, kind: evaluation.kind, score },
    });
  });
}

function delay(now: Date, seconds: number, deadline?: number) {
  return new Date(Math.min(now.getTime() + 1000 * Math.max(1, seconds), deadline ?? Infinity));
}

export async function processCase(
  db: Database, job: JobClaim, signal: AbortSignal, provider: Evaluator | null, limits: ExecutionLimits,
) {
  const { id } = payload.parse(job.payload);
  const t = evaluationCaseRuns;
  const lease = exists(db.select({ id: outboxJobs.id }).from(outboxJobs).where(currentLease(job)));
  const match = and(eq(t.id, id), lease);
  const [item] = await db.select({
    row: t, eval: evaluations, test: evaluationTestCases, now: sql<Date>`statement_timestamp()`.mapWith(t.createdAt),
  }).from(t).innerJoin(evaluations, eq(evaluations.id, t.evaluationId))
    .leftJoin(evaluationTestCases, eq(evaluationTestCases.id, t.testCaseId)).where(match);
  if (!item || !activeEvaluations.some((state) => state === item.eval.state)) return;
  const { row, eval: evaluation, test, now } = item;
  const deadline = row.dispatchStartedAt ? row.dispatchStartedAt.getTime() + limits.seconds * 1000
    : evaluation.createdAt.getTime() + cutoff * 1000;
  const updateState = (state: CaseState, fields: Partial<typeof t.$inferInsert> = {}) =>
    db.update(t).set({ ...fields, state, updatedAt: databaseNow, version: sql`${t.version} + 1` }).where(and(match, inArray(t.state, activeCases)));
  const finish = async (state: CaseState, failureCode: string | null = null, result?: Exclude<ExecutionResult, { state: "RUNNING" }>) => {
    const show = test?.visibility !== "HIDDEN" && state !== "SYSTEM_ERROR";
    await updateState(state, {
      completedAt: now, failureCode, cpuMs: result?.cpuMs, memoryKib: result?.memoryKib,
      stdout: show ? safeOutput(result?.stdout, 65536) : null,
      safeStderr: show ? safeOutput(result?.stderr, 8192) : null,
    });
    await settle(db, evaluation.id);
  };

  if (!activeCases.some((state) => state === row.state)) return settle(db, evaluation.id);
  if (row.state === "DISPATCHING") return finish("SYSTEM_ERROR", "AMBIGUOUS_DISPATCH");
  if (now.getTime() >= deadline) return finish("SYSTEM_ERROR", "RECONCILE_TIMEOUT");
  if (!provider) return finish("SYSTEM_ERROR", "PROVIDER_UNAVAILABLE");

  if (row.state === "PENDING") {
    const reserved = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(1936289905, 2)`);
      const [busy] = await tx.select({ count: count() }).from(t).where(inArray(t.state, ["DISPATCHING", "SUBMITTED"]));
      if (busy.count >= limits.concurrency) return false;
      const [saved] = await tx.update(t).set({
        state: "DISPATCHING", dispatchStartedAt: databaseNow, updatedAt: databaseNow,
      }).where(and(match, eq(t.state, "PENDING"))).returning({ id: t.id });
      if (!saved) return false;
      await tx.update(evaluations).set({ state: "RUNNING", startedAt: databaseNow, updatedAt: databaseNow })
        .where(and(eq(evaluations.id, evaluation.id), eq(evaluations.state, "QUEUED")));
      return true;
    });
    if (!reserved) return delay(now, 2, deadline);
    let token: string;
    try {
      token = await provider.submit({
        source: evaluation.sourceSnapshot, language: evaluation.language, stdin: test?.input ?? evaluation.customInput ?? "",
      }, signal);
    } catch (error) {
      if (error instanceof ProviderError && error.code === "PROVIDER_BUSY") {
        await updateState("PENDING", { dispatchStartedAt: null });
        return delay(now, error.retrySeconds ?? 5, deadline);
      }
      return finish("SYSTEM_ERROR", "AMBIGUOUS_DISPATCH");
    }
    await updateState("SUBMITTED", { providerToken: token });
    return delay(now, 1);
  }

  if (!row.providerToken) return finish("SYSTEM_ERROR", "PROVIDER_TOKEN_MISSING");
  const wait = Math.min(15, 2 ** Math.min(row.polls + 1, 4));
  let result: ExecutionResult;
  try {
    result = await provider.poll(row.providerToken, signal);
  } catch (error) {
    await updateState("SUBMITTED", { polls: row.polls + 1 });
    return delay(now, error instanceof ProviderError && error.retrySeconds ? error.retrySeconds : wait, deadline);
  }
  if (result.state === "RUNNING") {
    await updateState("SUBMITTED", { polls: row.polls + 1 });
    return delay(now, wait, deadline);
  }
  const state = result.state === "EXECUTED"
    ? test && comparableOutput(result.stdout ?? "") !== comparableOutput(test.expectedOutput) ? "WRONG_ANSWER" : "PASSED"
    : result.state;
  await finish(state, state === "SYSTEM_ERROR" ? "PROVIDER_SYSTEM_ERROR" : null, result);
}

export async function reconcileExpiredEvaluations(db: Database) {
  const rows = await db.select({ id: evaluations.id }).from(evaluations).where(and(
    inArray(evaluations.state, activeEvaluations), lte(evaluations.createdAt, sql`statement_timestamp() - make_interval(secs => ${cutoff})`),
  )).limit(5);
  for (const { id } of rows) {
    await db.update(evaluationCaseRuns).set({
      state: "SYSTEM_ERROR", failureCode: "RECONCILE_TIMEOUT", completedAt: databaseNow, updatedAt: databaseNow,
    }).where(and(eq(evaluationCaseRuns.evaluationId, id), inArray(evaluationCaseRuns.state, activeCases)));
    await settle(db, id);
  }
}
