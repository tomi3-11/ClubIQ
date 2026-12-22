import "server-only";
import { and, asc, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { assignments, assignmentRevisions, clubSessions, cohortRoadmaps, roadmapWeeks, submissions, tracks } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { afterCursor, beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow, lockCohort } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import { assignmentScope, lockWork, missingRevision, released, requireAssignedAccess, sessionScope } from "./access";
import type { assignmentQuery, editAssignment, editAssignmentRevision, moveAssignment, newAssignment, revisionConfig } from "./input";

export type Assignment = typeof assignments.$inferSelect;
export type AssignmentRevision = typeof assignmentRevisions.$inferSelect;

export function assignmentDto(row: Assignment) {
  return {
    id: row.id, sessionId: row.sessionId, title: row.title, lifecycle: row.lifecycle, currentRevisionId: row.currentRevisionId,
    publishAt: row.publishAt?.toISOString() ?? null, dueAt: row.dueAt?.toISOString() ?? null,
    allowLate: row.allowLate, maxAttempts: row.maxAttempts, version: row.version,
  };
}

export function revisionDto(revision: AssignmentRevision) {
  return {
    id: revision.id, assignmentId: revision.assignmentId, revisionNumber: revision.revisionNumber, state: revision.state,
    kind: revision.kind, title: revision.title, instructionsJson: revision.instructionsJson, rubricJson: revision.rubricJson,
    allowedLanguages: revision.allowedLanguages, starterSources: revision.starterSources,
    publicExamples: revision.publicExamples, requiredDeliverables: revision.requiredDeliverables, maxScore: revision.maxScore,
    publishedAt: revision.publishedAt?.toISOString() ?? null, version: revision.version,
  };
}

function dates(publishAt: Date | null | undefined, dueAt: Date | null | undefined) {
  if (publishAt && dueAt && dueAt < publishAt) throw new ApiError("VALIDATION_ERROR", "The deadline cannot precede release.");
}

function validateConfig(revision: Pick<AssignmentRevision, keyof z.output<typeof revisionConfig>>, completed: boolean) {
  const { requiredDeliverables, allowedLanguages, starterSources, kind, publicExamples, instructionsJson } = revision;
  if (new Set(requiredDeliverables).size !== requiredDeliverables.length ||
      new Set(allowedLanguages).size !== allowedLanguages.length ||
      Object.keys(starterSources).some((key) => !allowedLanguages.some((language) => language === key))) {
    throw new ApiError("VALIDATION_ERROR", "Check for repeated deliverables or languages and unsupported starter source languages.");
  }
  const match = kind === "CODE" ? requiredDeliverables.length === 1 && requiredDeliverables.includes("code") && allowedLanguages.length > 0
    : !requiredDeliverables.includes("code") && !allowedLanguages.length && !publicExamples.length &&
      (kind !== "REPORT" || !requiredDeliverables.includes("repository"));
  if (!match) throw new ApiError("VALIDATION_ERROR", "The deliverables and language settings must match the assignment kind.");
  if (completed && !instructionsJson.content.length) throw new ApiError("VALIDATION_ERROR", "Add instructions before publishing.");
}

function validateCohort(lifecycle: Awaited<ReturnType<typeof lockCohort>>["lifecycle"]) {
  if (lifecycle !== "UPCOMING" && lifecycle !== "ACTIVE") throw new ApiError("CONFLICT", "The cohort is closed to assignments.");
}

export async function listAssignments(db: Database, access: Access, cohortId: string,
  filter: PageFilter & Omit<z.output<typeof assignmentQuery>, "cursor"> & { publishedOnly?: boolean; dueFrom?: Date },
) {
  const actor = await access.policy().requireCohortAccess(cohortId, "read");
  const t = assignments;
  const sortColumn = filter.dueFrom ? t.dueAt : t.createdAt;
  const order = filter.dueFrom ? asc : desc;
  const cursor = filter.dueFrom ? afterCursor : beforeCursor;
  const admin = actor.role === "LEADER" && !filter.publishedOnly;
  const draft = alias(assignmentRevisions, "list_draft");
  const rows = await db.select({
    id: t.id, cursorTime: cursorTime(sortColumn), row: t, track: tracks.slug, week: roadmapWeeks.weekNumber,
    sessionTitle: clubSessions.title, kind: sql<AssignmentRevision["kind"] | null>`coalesce(${assignmentRevisions.kind}, ${draft.kind})`,
  }).from(t).innerJoin(clubSessions, eq(clubSessions.id, t.sessionId))
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId)).innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
    .leftJoin(assignmentRevisions, and(eq(assignmentRevisions.id, t.currentRevisionId), eq(assignmentRevisions.assignmentId, t.id)))
    .leftJoin(draft, admin ? and(eq(draft.assignmentId, t.id), eq(draft.state, "DRAFT")) : sql`false`)
    .where(and(
      eq(cohortRoadmaps.cohortId, cohortId), actor.role === "LEADER" && !filter.publishedOnly ? undefined : released,
      filter.track ? eq(tracks.slug, filter.track) : undefined,
      filter.week ? eq(roadmapWeeks.weekNumber, filter.week) : undefined,
      filter.sessionId ? eq(t.sessionId, filter.sessionId) : undefined,
      filter.status ? eq(t.lifecycle, filter.status) : undefined,
      filter.dueFrom ? gte(t.dueAt, filter.dueFrom) : undefined, cursor(sortColumn, t.id, filter.after),
    )).orderBy(order(sortColumn), order(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, track, week, kind, sessionTitle }) => ({
    ...assignmentDto(row), cohortId, track, week, kind, ...(admin ? { sessionTitle } : {}),
  })), nextCursor };
}

async function hasFinalAttempts(db: Database | Transaction, assignmentId: string) {
  const [row] = await db.select({ id: submissions.id }).from(submissions)
    .where(and(eq(submissions.assignmentId, assignmentId), isNotNull(submissions.submittedAt))).limit(1);
  return !!row;
}

export async function getAssignment(db: Database, access: Access, id: string) {
  const item = await assignmentScope(db, id);
  await requireAssignedAccess(access, item);
  const actor = await access.policy().requireMember();
  const attempts = await db.select({
    id: submissions.id, status: submissions.status, finalScore: submissions.finalScore, attemptNumber: submissions.attemptNumber,
  }).from(submissions).where(and(eq(submissions.assignmentId, id), eq(submissions.userId, actor.userId)))
    .orderBy(desc(submissions.attemptNumber)).limit(25);
  const [draft, finalAttempts] = actor.role === "LEADER"
    ? await Promise.all([currentDraft(db, id), hasFinalAttempts(db, id)]) : [];
  return {
    ...assignmentDto(item.row), cohortId: item.cohortId, track: item.track.slug, week: item.week,
    revision: item.revision ? revisionDto(item.revision) : null, ownAttempts: attempts,
    ...(actor.role === "LEADER" ? { draftRevisionId: draft?.id ?? null, hasFinalAttempts: finalAttempts } : {}),
  };
}

export async function createAssignment(db: Database, access: Access, sessionId: string, input: z.output<typeof newAssignment>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const observed = await sessionScope(tx, sessionId);
    const cohort = await lockCohort(tx, observed.cohortId);
    const [session] = await tx.select().from(clubSessions).where(eq(clubSessions.id, sessionId)).for("no key update");
    validateCohort(cohort.lifecycle);
    if (session.status === "CANCELLED") throw new ApiError("CONFLICT", "The session was cancelled.");
    const { revision, ...fields } = input;
    dates(fields.publishAt, fields.dueAt);
    const options = { ...revision, title: input.title, rubricJson: revision.rubricJson ?? null };
    validateConfig(options, false);
    const [row] = await tx.insert(assignments).values({ sessionId, ...fields }).returning();
    const [draft] = await tx.insert(assignmentRevisions).values({ ...options, assignmentId: row.id, revisionNumber: 1 }).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "assignment.create", resourceType: "assignment", resourceId: row.id, requestId,
      safeMetadata: { sessionId, kind: draft.kind },
    });
    return { ...assignmentDto(row), draft: revisionDto(draft) };
  });
}

export async function updateAssignment(db: Database, access: Access, id: string, input: z.output<typeof editAssignment>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { row } = await lockWork(tx, id);
    if (row.version !== input.version) throw staleRecord();
    if (row.lifecycle === "ARCHIVED") throw new ApiError("CONFLICT", "Archived assignments cannot be rescheduled.");
    const publishAt = input.publishAt === undefined ? row.publishAt : input.publishAt;
    const dueAt = input.dueAt === undefined ? row.dueAt : input.dueAt;
    if (row.currentRevisionId && !publishAt) throw new ApiError("VALIDATION_ERROR", "A released assignment requires a publication date.");
    dates(publishAt, dueAt);
    const [saved] = await tx.update(assignments).set({ ...input, version: row.version + 1, updatedAt: databaseNow })
      .where(eq(assignments.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "assignment.schedule", resourceType: "assignment", resourceId: id, requestId,
      safeMetadata: { oldDueAt: row.dueAt?.toISOString() ?? null, newDueAt: saved.dueAt?.toISOString() ?? null, allowLate: saved.allowLate },
    });
    return assignmentDto(saved);
  });
}

async function currentDraft(db: Database | Transaction, id: string) {
  const [row] = await db.select().from(assignmentRevisions)
    .where(and(eq(assignmentRevisions.assignmentId, id), eq(assignmentRevisions.state, "DRAFT")));
  return row;
}

export async function assignmentRevision(db: Database | Transaction, id: string) {
  const [row] = await db.select().from(assignmentRevisions).where(eq(assignmentRevisions.id, id));
  if (!row) throw missingRevision();
  return row;
}

export async function listAssignmentRevisions(db: Database, access: Access, id: string, filter: PageFilter) {
  await access.policy().requireLeader();
  await assignmentScope(db, id);
  const t = assignmentRevisions;
  const rows = await db.select({
    id: t.id, cursorTime: cursorTime(t.createdAt), revisionNumber: t.revisionNumber, title: t.title, state: t.state, version: t.version,
  }).from(t).where(and(eq(t.assignmentId, id), beforeCursor(t.createdAt, t.id, filter.after)))
    .orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ id, revisionNumber, title, state, version }) => ({ id, revisionNumber, title, state, version })), nextCursor };
}

export async function getAssignmentRevision(db: Database, access: Access, id: string) {
  await access.policy().requireLeader();
  return revisionDto(await assignmentRevision(db, id));
}

export async function lockAssignmentDraft(tx: Transaction, id: string, version: number) {
  const observed = await assignmentRevision(tx, id);
  const scope = await lockWork(tx, observed.assignmentId);
  const revision = await assignmentRevision(tx, id);
  if (revision.version !== version) throw staleRecord();
  if (revision.state !== "DRAFT" || scope.row.lifecycle === "ARCHIVED") {
    throw new ApiError("CONFLICT", "Only an unarchived draft revision can change.");
  }
  return { scope, revision };
}

export async function updateAssignmentRevision(
  db: Database, access: Access, id: string, input: z.output<typeof editAssignmentRevision>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision } = await lockAssignmentDraft(tx, id, input.version);
    validateConfig({ ...input, rubricJson: input.rubricJson ?? null }, false);
    const [edited] = await tx.update(assignmentRevisions).set({
      ...input, rubricJson: input.rubricJson ?? null, version: revision.version + 1, updatedAt: databaseNow,
    }).where(eq(assignmentRevisions.id, id)).returning();
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "assignment_revision.edit", resourceType: "assignment_revision", resourceId: id, requestId });
    return revisionDto(edited);
  });
}

type CloneCases = (tx: Transaction, from: string, to: string) => Promise<unknown>;
export async function cloneAssignmentDraft(db: Database, access: Access, id: string, requestId: string, cloneCases?: CloneCases) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { row, revision } = await lockWork(tx, id);
    if (!revision || row.lifecycle === "ARCHIVED") throw new ApiError("CONFLICT", "A released, unarchived assignment is required.");
    if (await currentDraft(tx, id)) throw new ApiError("CONFLICT", "This assignment already has a draft.");
    const [draft] = await tx.insert(assignmentRevisions).values({
      assignmentId: id, revisionNumber: revision.revisionNumber + 1, kind: revision.kind, title: revision.title,
      instructionsJson: revision.instructionsJson, rubricJson: revision.rubricJson, allowedLanguages: revision.allowedLanguages,
      starterSources: revision.starterSources, publicExamples: revision.publicExamples,
      requiredDeliverables: revision.requiredDeliverables, maxScore: revision.maxScore,
    }).returning();
    if (revision.kind === "CODE") await cloneCases?.(tx, revision.id, draft.id);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "assignment_revision.draft", resourceType: "assignment_revision", resourceId: draft.id,
      requestId, safeMetadata: { sourceRevisionId: revision.id },
    });
    return revisionDto(draft);
  });
}

type PublishCode = (tx: Transaction, revision: AssignmentRevision) => Promise<AssignmentRevision["publicExamples"]>;
export async function publishAssignment(
  db: Database, access: Access, id: string, version: number, requestId: string, publishCode?: PublishCode,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { scope, revision } = await lockAssignmentDraft(tx, id, version);
    validateCohort(scope.lifecycle);
    if (scope.session.status === "CANCELLED") throw new ApiError("CONFLICT", "The session was cancelled.");
    if (await hasFinalAttempts(tx, scope.row.id)) {
      throw new ApiError("CONFLICT", "Create a new assignment to make changes after final submissions.");
    }
    validateConfig(revision, true);
    if (revision.kind === "CODE" && !publishCode) throw new ApiError("UNAVAILABLE", "Code publication requires a configured evaluator.");
    const examples = revision.kind === "CODE" ? await publishCode!(tx, revision) : undefined;
    const publishAt = scope.row.publishAt ?? scope.now;
    dates(publishAt, scope.row.dueAt);
    const [published] = await tx.update(assignmentRevisions).set({
      state: "PUBLISHED", publicExamples: examples, version: revision.version + 1, updatedAt: databaseNow, publishedAt: databaseNow,
    }).where(eq(assignmentRevisions.id, id)).returning();
    await tx.update(assignments).set({
      currentRevisionId: id, title: published.title, publishAt, lifecycle: scope.row.lifecycle === "CLOSED" ? "CLOSED" : "PUBLISHED",
      version: scope.row.version + 1, updatedAt: databaseNow,
    }).where(eq(assignments.id, scope.row.id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "assignment_revision.publish", resourceType: "assignment_revision", resourceId: id,
      requestId, safeMetadata: { assignmentId: scope.row.id, kind: revision.kind },
    });
    return revisionDto(published);
  });
}

export async function transitionAssignment(
  db: Database, access: Access, id: string, input: z.output<typeof moveAssignment>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const scope = await lockWork(tx, id);
    if (scope.row.version !== input.version) throw staleRecord();
    const old = scope.row.lifecycle;
    const valid = (old === "DRAFT" && input.lifecycle === "ARCHIVED") ||
      (old === "PUBLISHED" && ["CLOSED", "ARCHIVED"].includes(input.lifecycle)) ||
      (old === "CLOSED" && ["PUBLISHED", "ARCHIVED"].includes(input.lifecycle));
    if (!valid) throw new ApiError("CONFLICT", "Invalid assignment lifecycle transition.");
    if (input.lifecycle === "PUBLISHED") {
      validateCohort(scope.lifecycle);
      if (scope.session.status === "CANCELLED" || !scope.revision) throw new ApiError("CONFLICT", "The assignment cannot reopen.");
    }
    const [row] = await tx.update(assignments).set({
      lifecycle: input.lifecycle, version: scope.row.version + 1, updatedAt: databaseNow,
    }).where(eq(assignments.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "assignment.transition", resourceType: "assignment", resourceId: id,
      requestId, safeMetadata: { oldLifecycle: old, newLifecycle: input.lifecycle },
    });
    return assignmentDto(row);
  });
}
