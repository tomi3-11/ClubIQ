import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as s from "@/server/db/schema";
import { judge0, ProviderError, evaluatorConfig, type Evaluator, type ExecutionResult } from "@/server/integrations/evaluator/judge0";
import { createAssignment, publishAssignment } from "@/server/modules/assignments/service";
import { createSubmission, finalizeSubmission, getSubmission, updateSubmission } from "@/server/modules/assignments/submissions";
import { comparableOutput, processCase, reconcileExpiredEvaluations } from "@/server/modules/evaluation/jobs";
import {
  authorizeRefresh, caseJobKind, dispatchEvaluation, getEvaluation, latestFinalEvaluation, listEvaluations, queueFinal, retryFinal, startPractice,
} from "@/server/modules/evaluation/service";
import { availableTests, readSuite, replaceSuite } from "@/server/modules/evaluation/test-cases";
import type { RichDocument } from "@/shared/contracts/rich-text";
import { testDatabase } from "./support/database";
import { learningFixture } from "./support/learning";

let database: Awaited<ReturnType<typeof testDatabase>>;
let learning: Awaited<ReturnType<typeof learningFixture>>;
const id = randomUUID;
const limits = { day: 100, seconds: 120, concurrency: 12 };
const instructions: RichDocument = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Multiply the input." }] }] };
const suite = [
  { visibility: "SAMPLE" as const, input: "sample-fixture", expectedOutput: "two", weight: 1, label: "Example" },
  { visibility: "HIDDEN" as const, input: "hidden-fixture-input", expectedOutput: "hidden-fixture-answer", weight: 3, label: "Hidden test" },
];

beforeAll(async () => {
  vi.stubEnv("EVALUATOR_ENABLED", "true");
  vi.stubEnv("EVALUATOR_ISOLATION_VERIFIED", "true");
  vi.stubEnv("EVALUATOR_BASE_URL", "https://isolated-runner.example/internal");
  vi.stubEnv("EVALUATOR_ALLOWED_HOST", "isolated-runner.example");
  vi.stubEnv("EVALUATOR_API_KEY", "the-test-api-key-is-not-real");
  vi.stubEnv("EVALUATOR_LANGUAGE_MAP", '{"javascript":63,"python":71,"cpp":54}');
  database = await testDatabase();
  learning = await learningFixture(database.db);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await database?.close();
});

async function exercise() {
  const { db } = database;
  const { leader, student, session } = learning;
  const draft = await createAssignment(db, leader.access, session, {
    title: "Code exercise", allowLate: false, maxAttempts: 2,
    revision: { kind: "CODE", maxScore: 10, instructionsJson: instructions, requiredDeliverables: ["code"],
      allowedLanguages: ["javascript"], publicExamples: [], starterSources: { javascript: "console.log('two')" } },
  }, id());
  const tests = await replaceSuite(db, leader.access, draft.draft.id, { version: 1, cases: suite }, id());
  const revision = await publishAssignment(db, leader.access, draft.draft.id, tests.version, id(), availableTests);
  const created = await createSubmission(db, student.access, draft.id, { language: "javascript" }, id());
  const row = await updateSubmission(db, student.access, created.data.id, { version: 1, sourceCode: "console.log('two')" });
  return { draft, row, revision };
}

function provider(run: (stdin: string) => ExecutionResult): Evaluator {
  const associated = new Map<string, string>();
  return {
    submit: vi.fn(async ({ stdin }) => {
      const token = id();
      associated.set(token, stdin);
      return token;
    }),
    poll: vi.fn(async (token) => run(associated.get(token)!)),
  };
}

async function advance(evalId: string, evaluator: Evaluator, steps = 3) {
  const { db } = database;
  const handlers = new Map([[caseJobKind, (job: Parameters<typeof processCase>[1], signal: AbortSignal) =>
    processCase(db, job, signal, evaluator, limits)]]);
  for (let i = 0; i < steps; i++) {
    const rows = await db.select({ id: s.evaluationCaseRuns.id }).from(s.evaluationCaseRuns).where(eq(s.evaluationCaseRuns.evaluationId, evalId));
    await db.update(s.outboxJobs).set({ availableAt: new Date(0) })
      .where(inArray(s.outboxJobs.dedupeKey, rows.map((item) => `evaluation-case-${item.id}`)));
    await Promise.all([dispatchEvaluation(db, handlers, evalId), dispatchEvaluation(db, handlers, evalId)]);
  }
}

const finalizer = (tx: Parameters<typeof queueFinal>[0], row: Parameters<typeof queueFinal>[1], revision: Parameters<typeof queueFinal>[2], request: string) =>
  queueFinal(tx, row, revision, request, limits);

it("runs isolated Judge0 requests with fixed limits and no expected answers or blocking waits", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ token: "fixture" }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ status: { id: 3 }, stdout: "dHdvCg==", time: "0.012", memory: 1500 }));
  const trusted = judge0(evaluatorConfig(), fetcher);
  await trusted.submit({ source: "console.log('two')", language: "javascript", stdin: "sample" }, new AbortController().signal);
  const [path, init] = fetcher.mock.calls[0];
  expect(String(path)).toBe("https://isolated-runner.example/internal/submissions?base64_encoded=true&wait=false");
  const body = JSON.parse(init?.body as string);
  expect(body).toMatchObject({ enable_network: false, cpu_time_limit: 2, wall_time_limit: 5, memory_limit: 262144, max_file_size: 64 });
  expect(body).not.toHaveProperty("expected_output");
  expect(body).not.toHaveProperty("callback_url");
  expect(await trusted.poll("fixture", new AbortController().signal)).toMatchObject({ state: "EXECUTED", stdout: "two\n", cpuMs: 12 });
  expect(comparableOutput("  a  \r\nb\n\n")).toBe("  a\nb");
});

it("runs only samples or custom stdin and stops cross-user evaluation access", async () => {
  const { db } = database;
  const { leader, student, peer, outsider } = learning;
  const { row, revision } = await exercise();
  expect(revision.publicExamples).toEqual([{ label: "Example", input: suite[0].input, expectedOutput: suite[0].expectedOutput }]);
  await expect(readSuite(db, student.access, revision.id, id())).rejects.toMatchObject({ status: 403 });
  expect((await readSuite(db, leader.access, revision.id, id())).cases[1]).toMatchObject({ input: suite[1].input });
  await expect(replaceSuite(db, leader.access, revision.id, { version: revision.version, cases: [] }, id())).rejects.toMatchObject({ status: 409 });
  await expect(startPractice(db, peer.access, row.id, { mode: "SAMPLE", language: "javascript" }, id(), limits)).rejects.toMatchObject({ status: 404 });
  const run = await startPractice(db, student.access, row.id, { mode: "SAMPLE", language: "javascript" }, id(), limits);
  const fake = provider(() => ({ state: "EXECUTED", stdout: "two\n" }));
  await advance(run.id, fake);
  expect(fake.submit).toHaveBeenCalledTimes(1);
  expect(fake.submit).toHaveBeenCalledWith(expect.objectContaining({ stdin: suite[0].input }), expect.any(AbortSignal));
  const own = await getEvaluation(db, student.access, run.id);
  expect(own).toMatchObject({ state: "COMPLETED", score: null, cases: [{ state: "PASSED", stdout: "two\n" }], hidden: { total: 0 } });
  await expect(getEvaluation(db, outsider.access, run.id)).rejects.toMatchObject({ status: 404 });
  await expect(authorizeRefresh(db, peer.access, run.id)).rejects.toMatchObject({ status: 404 });
  const custom = await startPractice(db, student.access, row.id, { mode: "CUSTOM", language: "javascript", stdin: "user-input" }, id(), limits);
  const compile = provider(() => ({ state: "COMPILE_ERROR", stderr: "A syntax error" }));
  await advance(custom.id, compile);
  expect(await getEvaluation(db, student.access, custom.id)).toMatchObject({ score: null, cases: [{ state: "COMPILE_ERROR", stderr: "A syntax error" }] });
});

it("freezes and scores final work exactly once and strips hidden output, even for an echoing student program", async () => {
  const { db } = database;
  const { student, leader } = learning;
  const { row } = await exercise();
  const finals = await Promise.all(Array.from({ length: 4 }, () =>
    finalizeSubmission(db, student.access, row.id, row.version, "code-final", id(), finalizer)));
  expect(finals.every((result) => result.status === 202)).toBe(true);
  const run = (await latestFinalEvaluation(db, row.id))!;
  const fake = provider((input) => ({ state: "EXECUTED", stdout: input === suite[0].input ? "two \r\n" : input, stderr: input }));
  await advance(run.id, fake);
  expect(fake.submit).toHaveBeenCalledTimes(2);
  const dto = await getEvaluation(db, student.access, run.id);
  expect(dto).toMatchObject({ state: "COMPLETED", score: 3, hidden: { total: 1, passed: 0 }, cases: [{ state: "PASSED" }] });
  for (const view of [dto, await getEvaluation(db, leader.access, run.id), await listEvaluations(db, student.access, row.id, { limit: 10 })]) {
    expect(JSON.stringify(view)).not.toContain(suite[1].input);
    expect(JSON.stringify(view)).not.toContain(suite[1].expectedOutput);
    expect(JSON.stringify(view)).not.toContain("providerToken");
  }
  const hidden = await db.select().from(s.evaluationCaseRuns).where(and(eq(s.evaluationCaseRuns.evaluationId, run.id),
    eq(s.evaluationCaseRuns.position, 2)));
  expect(hidden).toMatchObject([{ stdout: null, safeStderr: null, state: "WRONG_ANSWER" }]);
  expect(await getSubmission(db, student.access, row.id)).toMatchObject({ status: "GRADED", finalScore: 3, attemptNumber: 1 });
});

it("fails ambiguous dispatch without replay or a grade and retries the same frozen submission explicitly", async () => {
  const { db } = database;
  const { student, leader } = learning;
  const { row } = await exercise();
  await finalizeSubmission(db, student.access, row.id, row.version, "fail-once", id(), finalizer);
  const prior = (await latestFinalEvaluation(db, row.id))!;
  const broken: Evaluator = {
    submit: vi.fn(async () => { throw new ProviderError("AMBIGUOUS_DISPATCH"); }),
    poll: vi.fn(async () => ({ state: "RUNNING" as const })),
  };
  await advance(prior.id, broken);
  expect(broken.submit).toHaveBeenCalledTimes(2);
  expect(await getEvaluation(db, student.access, prior.id)).toMatchObject({ state: "FAILED", score: null });
  const failed = await getSubmission(db, student.access, row.id);
  expect(failed).toMatchObject({ status: "EVALUATION_FAILED", finalScore: null });
  const [retry, replay] = await Promise.all(Array.from({ length: 2 }, () =>
    retryFinal(db, leader.access, row.id, { version: failed.version, reason: "Provider recovered" }, "explicit-retry", id(), limits)));
  expect(retry.id).toBe(replay.id);
  expect(retry.retryOfId).toBe(prior.id);
  const fake = provider((input) => ({ state: "EXECUTED", stdout: input === suite[0].input ? "two" : suite[1].expectedOutput }));
  await advance(retry.id, fake);
  expect(await getSubmission(db, student.access, row.id)).toMatchObject({ attemptNumber: 1, status: "GRADED", finalScore: 10 });
});

it("enforces budgets and reconciles expired work without producing a grade", async () => {
  const { db } = database;
  const { student } = learning;
  const { row } = await exercise();
  await expect(queueCaseBudgetFailure(row.id)).rejects.toMatchObject({ status: 429 });
  const run = await startPractice(db, student.access, row.id, { mode: "CUSTOM", language: "javascript", stdin: "custom" }, id(), limits);
  await startPractice(db, student.access, row.id, { mode: "CUSTOM", language: "javascript", stdin: "custom" }, id(), limits);
  await expect(startPractice(db, student.access, row.id, { mode: "CUSTOM", language: "javascript", stdin: "custom" }, id(), limits))
    .rejects.toMatchObject({ status: 429 });
  await db.update(s.evaluations).set({ createdAt: new Date(0) }).where(eq(s.evaluations.userId, student.user.id));
  await reconcileExpiredEvaluations(db);
  expect(await getEvaluation(db, student.access, run.id)).toMatchObject({ state: "FAILED", score: null });
  const outcomes = ["RUNTIME_ERROR", "TIME_LIMIT", "MEMORY_LIMIT", "OUTPUT_LIMIT"] as const;
  for (const state of outcomes) {
    const sample = await startPractice(db, student.access, row.id, { mode: "CUSTOM", language: "javascript", stdin: state }, id(), limits);
    await advance(sample.id, provider(() => ({ state })));
    expect(await getEvaluation(db, student.access, sample.id)).toMatchObject({ score: null, cases: [{ state }] });
    // Move to the next limiter window without touching product records.
    await db.delete(s.rateLimitWindows).where(eq(s.rateLimitWindows.bucketKey, `evaluation:practice:${student.user.id}`));
  }

  function queueCaseBudgetFailure(submissionId: string) {
    return finalizeSubmission(db, student.access, submissionId, row.version, "global-cap", id(),
      (tx, submission, revision, request) => queueFinal(tx, submission, revision, request, { ...limits, day: 1 }));
  }
});
