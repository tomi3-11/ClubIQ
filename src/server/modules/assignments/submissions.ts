import "server-only";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { withIdempotency } from "@/server/db/idempotency";
import { assignmentRevisions, files, submissions, submissionFiles, submissionReviews, users } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import { sourceLines } from "@/shared/contracts/code-review";
import {
  assertWorkOpen, assignmentScope, lockOwnDraft, lockWork, missingSubmission, requireActiveEnrolment, requireAssignedAccess, submissionById,
} from "./access";
import type { editSubmission, newSubmission, submissionGrade, submissionQuery } from "./input";
import { assignmentRevision, type AssignmentRevision } from "./service";

export type Submission = typeof submissions.$inferSelect;

export function attemptInfo(row: Submission) {
  return {
    id: row.id, assignmentId: row.assignmentId, revisionId: row.revisionId, attemptNumber: row.attemptNumber, status: row.status,
    submittedAt: row.submittedAt?.toISOString() ?? null, isLate: row.isLate, finalScore: row.finalScore, version: row.version,
    gradedAt: row.gradedAt?.toISOString() ?? null,
  };
}

async function linkedFiles(db: Database | Transaction, id: string) {
  return db.select({ id: files.id, name: files.safeOriginalName, mimeType: files.mimeType, state: files.state })
    .from(submissionFiles).innerJoin(files, eq(files.id, submissionFiles.fileId)).where(eq(submissionFiles.submissionId, id))
    .orderBy(asc(submissionFiles.attachedAt), asc(files.id));
}

async function manualReviews(db: Database | Transaction, submissionId: string) {
  const t = submissionReviews;
  // Allowlist student-facing fields. Correction reasons stay in the review ledger.
  const rows = await db.select({
    reviewerName: sql<string>`coalesce(${t.reviewerName}, ${users.name})`,
    score: t.score, notes: t.feedback, lineComments: t.lineComments, createdAt: t.createdAt,
  }).from(t).innerJoin(users, eq(t.reviewerUserId, users.id))
    .where(eq(t.submissionId, submissionId)).orderBy(desc(t.createdAt), desc(t.id));
  return rows.map(review => ({
    ...review, type: "MANUAL" as const, createdAt: review.createdAt.toISOString(),
  }));
}

async function submissionDetails(db: Database | Transaction, row: Submission, leader = false) {
  const files = await linkedFiles(db, row.id);
  const reviews = row.status === "GRADED" ? await manualReviews(db, row.id) : [];
  const [author] = leader ? await db.select({ name: users.name }).from(users).where(eq(users.id, row.userId)) : [];
  return {
    ...attemptInfo(row),
    ...(leader ? { userId: row.userId, displayName: author?.name } : {}),
    language: row.language, sourceCode: row.sourceCode, writtenResponse: row.writtenResponse, repositoryUrl: row.repositoryUrl,
    feedback: row.feedback, files, reviews,
  };
}

export async function listSubmissions(db: Database, access: Access, id: string, filter: PageFilter & Omit<z.output<typeof submissionQuery>, "cursor">) {
  const scope = await assignmentScope(db, id);
  await requireAssignedAccess(access, scope);
  const actor = await access.policy().requireMember();
  const leader = actor.role === "LEADER";
  if (!leader && filter.userId && filter.userId !== actor.userId) throw new ApiError("FORBIDDEN", "You can only list your own attempts.");
  const owner = leader ? filter.userId : actor.userId;
  const rows = await db.select({ id: submissions.id, cursorTime: cursorTime(submissions.createdAt), row: submissions,
    displayName: users.name, maxScore: assignmentRevisions.maxScore })
    .from(submissions).innerJoin(assignmentRevisions, eq(assignmentRevisions.id, submissions.revisionId))
    .leftJoin(users, leader ? eq(users.id, submissions.userId) : sql`false`).where(and(
      eq(submissions.assignmentId, id), owner ? eq(submissions.userId, owner) : undefined,
      filter.status ? eq(submissions.status, filter.status) : undefined, beforeCursor(submissions.createdAt, submissions.id, filter.after),
    )).orderBy(desc(submissions.createdAt), desc(submissions.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, displayName, maxScore }) => ({
    ...attemptInfo(row), ...(leader ? { userId: row.userId, displayName, maxScore } : {}),
  })), nextCursor };
}

export async function getSubmission(db: Database, access: Access, id: string, ownOnly = false) {
  const owner = ownOnly ? (await access.policy().requireMember()).userId : undefined;
  const row = await submissionById(db, id, owner);
  const scope = await assignmentScope(db, row.assignmentId);
  await requireAssignedAccess(access, scope, row.userId);
  const actor = await access.policy().requireMember();
  if (!row.submittedAt && actor.userId !== row.userId && (row.sourceCode !== null || scope.revision?.kind === "CODE")) {
    throw missingSubmission();
  }
  return submissionDetails(db, row, actor.role === "LEADER" && !ownOnly);
}

function verifyLanguage(revision: AssignmentRevision, language: Submission["language"] | undefined) {
  if (language && !revision.allowedLanguages.includes(language)) throw new ApiError("VALIDATION_ERROR", "This language is unavailable for the assignment.");
}

async function attemptsUsed(tx: Transaction, userId: string, assignmentId: string) {
  const [result] = await tx.select({ count: count() }).from(submissions).where(and(
    eq(submissions.assignmentId, assignmentId), eq(submissions.userId, userId), sql`${submissions.submittedAt} is not null`,
  ));
  return result.count;
}

function assertAttempts(maximum: number | null, used: number) {
  if (maximum !== null && used >= maximum) throw new ApiError("CONFLICT", "The assignment attempt limit has been reached.");
}

export async function createSubmission(db: Database, access: Access, id: string, input: z.output<typeof newSubmission>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "member");
    const scope = await lockWork(tx, id);
    await requireActiveEnrolment(tx, actor.userId, scope.cohortId);
    const { revision } = assertWorkOpen(scope);
    verifyLanguage(revision, input.language);
    const [current] = await tx.select().from(submissions).where(and(
      eq(submissions.assignmentId, id), eq(submissions.userId, actor.userId), eq(submissions.status, "DRAFT"),
    )).for("no key update");
    if (current) {
      if (current.revisionId === revision.id || !input.refreshRevision) return { data: await submissionDetails(tx, current), created: false };
      const keepCode = current.language && revision.allowedLanguages.includes(current.language);
      if (!revision.requiredDeliverables.includes("pdf")) await tx.delete(submissionFiles).where(eq(submissionFiles.submissionId, current.id));
      const [row] = await tx.update(submissions).set({
        revisionId: revision.id, language: input.language ?? (keepCode ? current.language : null),
        sourceCode: keepCode ? current.sourceCode : null,
        writtenResponse: revision.requiredDeliverables.includes("text") ? current.writtenResponse : null,
        repositoryUrl: revision.requiredDeliverables.includes("repository") ? current.repositoryUrl : null,
        version: current.version + 1, updatedAt: databaseNow,
      }).where(eq(submissions.id, current.id)).returning();
      await recordAuditEvent(tx, {
        actorUserId: actor.userId, action: "submission.refresh_revision", resourceType: "submission", resourceId: row.id, requestId,
        safeMetadata: { assignmentId: id, oldRevisionId: current.revisionId, newRevisionId: row.revisionId },
      });
      return { data: await submissionDetails(tx, row), created: false };
    }
    const start = await attemptsUsed(tx, actor.userId, id);
    assertAttempts(scope.row.maxAttempts, start);
    const [row] = await tx.insert(submissions).values({
      assignmentId: id, revisionId: revision.id, userId: actor.userId, attemptNumber: start + 1, language: input.language,
      sourceCode: input.language ? revision.starterSources[input.language] : undefined,
    }).returning();
    return { data: await submissionDetails(tx, row), created: true };
  });
}

async function verifyFiles(tx: Transaction, row: Submission, ids: string[]) {
  if (!ids.length) return;
  const matches = await tx.select({ id: files.id }).from(files).where(and(
    inArray(files.id, ids), eq(files.state, "READY"), eq(files.purpose, "STUDENT_REPORT"),
    eq(files.intendedResourceType, "submission"), eq(files.intendedResourceId, row.id), eq(files.uploaderUserId, row.userId),
  )).orderBy(asc(files.id)).for("no key update");
  if (matches.length !== ids.length) throw new ApiError("VALIDATION_ERROR", "Attach PDFs that are ready and allocated to this draft.");
}

export async function updateSubmission(db: Database, access: Access, id: string, input: z.output<typeof editSubmission>) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "member");
    const { row, revision } = await lockOwnDraft(tx, actor.userId, id);
    if (row.version !== input.version) throw staleRecord();
    const { fileIds, ...changes } = input;
    verifyLanguage(revision, changes.language);
    if ((changes.sourceCode && !revision.requiredDeliverables.includes("code")) ||
        (changes.writtenResponse && revision.kind === "CODE") ||
        (changes.repositoryUrl && revision.kind !== "PROJECT") ||
        (fileIds?.length && revision.kind === "CODE")) {
      throw new ApiError("VALIDATION_ERROR", "This assignment does not accept the supplied deliverable.");
    }
    if (fileIds) {
      await verifyFiles(tx, row, fileIds);
      await tx.delete(submissionFiles).where(eq(submissionFiles.submissionId, id));
      if (fileIds.length) await tx.insert(submissionFiles).values(fileIds.map((fileId) => ({ fileId, submissionId: id })));
    }
    const [saved] = await tx.update(submissions).set({ ...changes, version: row.version + 1, updatedAt: databaseNow })
      .where(eq(submissions.id, id)).returning();
    return submissionDetails(tx, saved);
  });
}

function deliverables(revision: AssignmentRevision, row: Submission, totalFiles: number) {
  verifyLanguage(revision, row.language);
  const present = {
    code: Boolean(row.language && row.sourceCode?.trim()),
    text: Boolean(row.writtenResponse?.trim()),
    pdf: totalFiles > 0,
    repository: Boolean(row.repositoryUrl),
  };
  if (revision.requiredDeliverables.some((type) => !present[type])) {
    throw new ApiError("VALIDATION_ERROR", "Complete the required assignment deliverables before submitting.");
  }
}

type FinalCode = (tx: Transaction, row: Submission, revision: AssignmentRevision, requestId: string) => Promise<unknown>;

export async function finalizeSubmission(db: Database, access: Access, id: string, version: number, key: string, requestId: string, finalCode?: FinalCode) {
  const identity = await access.policy().requireMember();
  const result = await withIdempotency(db, {
    actorKey: identity.userId, routeKey: `assignment.finalize:${id}`, key, payload: { version },
  }, async (tx) => {
    const actor = await access.authorizeWrite(tx, "member");
    const submission = await submissionById(tx, id, actor.userId);
    const scope = await lockWork(tx, submission.assignmentId);
    await requireActiveEnrolment(tx, actor.userId, scope.cohortId);
  }, async (tx) => {
    const { row, scope, revision, late } = await lockOwnDraft(tx, identity.userId, id);
    if (row.version !== version) throw staleRecord();
    assertAttempts(scope.row.maxAttempts, await attemptsUsed(tx, row.userId, row.assignmentId));
    const attached = await linkedFiles(tx, id);
    await verifyFiles(tx, row, attached.map((file) => file.id));
    deliverables(revision, row, attached.length);
    const evaluate = revision.kind === "CODE" ? finalCode : undefined;
    const [saved] = await tx.update(submissions).set({
      status: evaluate ? "EVALUATING" : "REVIEW_PENDING", submittedAt: databaseNow, isLate: late,
      version: row.version + 1, updatedAt: databaseNow,
    }).where(eq(submissions.id, id)).returning();
    if (evaluate) await evaluate(tx, saved, revision, requestId);
    await recordAuditEvent(tx, {
      actorUserId: row.userId, action: "submission.finalize", resourceType: "submission", resourceId: id, requestId,
      safeMetadata: { assignmentId: row.assignmentId, revisionId: row.revisionId, attemptNumber: row.attemptNumber, late },
    });
    return { status: evaluate ? 202 : 200, data: { id, status: saved.status } };
  });
  const row = await submissionById(db, result.data!.id, identity.userId);
  return { data: await submissionDetails(db, row), status: result.status === 202 ? 202 as const : 200 as const, replayed: result.replayed };
}

export async function reviewSubmission(db: Database, access: Access, id: string, input: z.output<typeof submissionGrade>, requestId: string) {
  await access.policy().requireLeader();
  const observed = await submissionById(db, id);
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader", false, observed.userId);
    if (actor.userId === observed.userId) throw new ApiError("FORBIDDEN", "Another leader must review your submission.");
    await lockWork(tx, observed.assignmentId);
    const [row] = await tx.select().from(submissions).where(eq(submissions.id, id)).for("no key update");
    if (row.version !== input.version) throw staleRecord();
    if (!row.submittedAt) throw new ApiError("CONFLICT", "Only submitted attempts can be reviewed.");
    const revision = await assignmentRevision(tx, row.revisionId);
    const code = revision.kind === "CODE";
    if (!code && row.status !== "REVIEW_PENDING" && row.status !== "GRADED") {
      throw new ApiError("CONFLICT", "This submission is not ready for review.");
    }
    const comments = (input.lineComments ?? []).toSorted((a, b) => a.line - b.line);
    if (comments.length) {
      if (!code || !row.sourceCode) throw new ApiError("VALIDATION_ERROR", "Line comments require submitted code.");
      const count = sourceLines(row.sourceCode).length;
      if (comments.some(({ line }, index) => line < 1 || line > count || line === comments[index - 1]?.line)) {
        throw new ApiError("VALIDATION_ERROR", "Use one comment per line of the submitted code.");
      }
    }
    if (!input.feedback.trim() && !comments.length) throw new ApiError("VALIDATION_ERROR", "Include feedback for the student.");
    if (input.score > revision.maxScore) throw new ApiError("VALIDATION_ERROR", "The score exceeds this revision’s maximum.");
    if (row.finalScore !== null && input.score !== row.finalScore && !input.overrideReason) {
      throw new ApiError("VALIDATION_ERROR", "Provide an override reason when changing a grade.");
    }
    const [review] = await tx.insert(submissionReviews).values({
      submissionId: id, reviewerUserId: actor.userId, reviewerName: actor.user.name, score: input.score,
      feedback: input.feedback, lineComments: comments, overrideReason: input.overrideReason, createdAt: databaseNow,
    }).returning({ createdAt: submissionReviews.createdAt });
    const [saved] = await tx.update(submissions).set({
      status: "GRADED", finalScore: input.score, feedback: input.feedback, gradedAt: review.createdAt,
      version: row.version + 1, updatedAt: databaseNow,
    }).where(eq(submissions.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "submission.review", resourceType: "submission", resourceId: id, requestId,
      safeMetadata: { oldScore: row.finalScore, newScore: input.score, override: row.finalScore !== null },
    });
    return submissionDetails(tx, saved, true);
  });
}
