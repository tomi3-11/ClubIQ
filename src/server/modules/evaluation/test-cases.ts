import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { assignmentRevisions, evaluationTestCases, testVisibility } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import { version } from "@/server/modules/admissions/input";
import { assignmentRevision, lockAssignmentDraft, type AssignmentRevision } from "@/server/modules/assignments/service";
import { evaluatorConfig } from "@/server/integrations/evaluator/judge0";

export const caseText = z.string().max(16_384).refine((value) => !value.includes("\0") && Buffer.byteLength(value) <= 16_384);
const testCase = z.strictObject({
  visibility: z.enum(testVisibility.enumValues), input: caseText, expectedOutput: caseText,
  weight: z.number().int().min(1).max(10000), label: z.string().trim().min(1).max(120).optional(),
});
export const testSuite = z.strictObject({ version, cases: z.array(testCase).max(20) });

function testDto(test: typeof evaluationTestCases.$inferSelect) {
  return {
    id: test.id, position: test.position, visibility: test.visibility, input: test.input, expectedOutput: test.expectedOutput,
    weight: test.weight, label: test.label,
  };
}

function sampleDto({ input, expectedOutput, label }: typeof evaluationTestCases.$inferSelect) {
  return { input, expectedOutput, ...(label ? { label } : {}) };
}

export async function assignmentSamples(db: Database, access: Access, id: string) {
  await access.policy().requireLeader();
  const rows = await db.select().from(evaluationTestCases)
    .where(and(eq(evaluationTestCases.revisionId, id), eq(evaluationTestCases.visibility, "SAMPLE")))
    .orderBy(asc(evaluationTestCases.position));
  return rows.map(sampleDto);
}

export async function casesForRevision(db: Database | Transaction, revisionId: string) {
  return db.select().from(evaluationTestCases).where(eq(evaluationTestCases.revisionId, revisionId))
    .orderBy(asc(evaluationTestCases.position));
}

export async function readSuite(db: Database, access: Access, id: string, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const revision = await assignmentRevision(tx, id);
    const rows = await casesForRevision(tx, id);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "evaluation_tests.read", resourceType: "assignment_revision", resourceId: id,
      requestId, safeMetadata: { count: rows.length },
    });
    return { version: revision.version, cases: rows.map(testDto) };
  });
}

export async function replaceSuite(db: Database, access: Access, id: string, input: z.output<typeof testSuite>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision } = await lockAssignmentDraft(tx, id, input.version);
    if (revision.kind !== "CODE") throw new ApiError("CONFLICT", "Only code assignments have evaluation test cases.");
    await tx.delete(evaluationTestCases).where(eq(evaluationTestCases.revisionId, id));
    const rows = input.cases.length ? await tx.insert(evaluationTestCases).values(input.cases.map((item, index) => ({
      ...item, revisionId: id, position: index + 1,
    }))).returning() : [];
    await tx.update(assignmentRevisions).set({ version: revision.version + 1, updatedAt: databaseNow }).where(eq(assignmentRevisions.id, id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "evaluation_tests.replace", resourceType: "assignment_revision", resourceId: id,
      requestId, safeMetadata: { count: rows.length },
    });
    return { version: revision.version + 1, cases: rows.map(testDto) };
  });
}

export async function cloneSuite(tx: Transaction, from: string, to: string) {
  const rows = await casesForRevision(tx, from);
  if (rows.length) await tx.insert(evaluationTestCases).values(rows.map(({ position, visibility, input, expectedOutput, weight, label }) => ({
    revisionId: to, position, visibility, input, expectedOutput, weight, label,
  })));
}

export async function availableTests(tx: Transaction, revision: AssignmentRevision) {
  evaluatorConfig();
  const rows = await casesForRevision(tx, revision.id);
  if (!rows.some((item) => item.visibility === "HIDDEN") || !rows.some((item) => item.visibility === "SAMPLE")) {
    throw new ApiError("VALIDATION_ERROR", "Code publication requires at least one sample test and one hidden test.");
  }
  return rows.filter((item) => item.visibility === "SAMPLE").map(sampleDto);
}
