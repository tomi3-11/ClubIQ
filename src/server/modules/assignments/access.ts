import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { assignments, assignmentRevisions, clubSessions, cohortEnrolments, cohortRoadmaps, roadmapWeeks, submissions, tracks } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { lockCohort } from "@/server/modules/admissions/cohorts";

export const missingAssignment = () => new ApiError("NOT_FOUND", "The assignment was not found.");
export const missingSubmission = () => new ApiError("NOT_FOUND", "The submission was not found.");
export const missingRevision = () => new ApiError("NOT_FOUND", "The assignment revision was not found.");

export const released = and(
  eq(clubSessions.visibility, "PUBLISHED"),
  sql`${assignments.lifecycle} <> 'DRAFT'`,
  sql`${assignments.publishAt} <= statement_timestamp()`,
  eq(assignmentRevisions.state, "PUBLISHED"),
);

export async function sessionScope(db: Database | Transaction, id: string) {
  const [item] = await db.select({
    session: clubSessions, cohortId: cohortRoadmaps.cohortId, track: tracks, week: roadmapWeeks.weekNumber,
  }).from(clubSessions).innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId)).innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
    .where(eq(clubSessions.id, id));
  if (!item) throw new ApiError("NOT_FOUND", "The session was not found.");
  return item;
}

export async function assignmentScope(db: Database | Transaction, id: string) {
  const [item] = await db.select({
    row: assignments, session: clubSessions, cohortId: cohortRoadmaps.cohortId, track: tracks, week: roadmapWeeks.weekNumber,
    revision: assignmentRevisions, released: sql<boolean>`coalesce(${released}, false)`,
    late: sql<boolean>`coalesce(statement_timestamp() > ${assignments.dueAt}, false)`,
    now: sql<Date>`statement_timestamp()`.mapWith(assignments.createdAt),
  }).from(assignments).innerJoin(clubSessions, eq(clubSessions.id, assignments.sessionId))
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId)).innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
    .leftJoin(assignmentRevisions, and(eq(assignmentRevisions.id, assignments.currentRevisionId), eq(assignmentRevisions.assignmentId, assignments.id)))
    .where(eq(assignments.id, id));
  if (!item) throw missingAssignment();
  return item;
}

export type AssignmentScope = Awaited<ReturnType<typeof assignmentScope>>;

export async function lockWork(tx: Transaction, id: string) {
  const observed = await assignmentScope(tx, id);
  const cohort = await lockCohort(tx, observed.cohortId);
  await tx.select({ id: clubSessions.id }).from(clubSessions).where(eq(clubSessions.id, observed.session.id)).for("no key update");
  await tx.select({ id: assignments.id }).from(assignments).where(eq(assignments.id, id)).for("no key update");
  return { ...await assignmentScope(tx, id), lifecycle: cohort.lifecycle };
}

export async function requireAssignedAccess(access: Access, item: AssignmentScope, owner?: string) {
  return access.policy({
    async resource() {
      return { visibility: item.released ? "cohort" : "leader", cohortId: item.cohortId, ownerUserId: owner };
    },
  }).requireResourceAccess(owner ? "submission" : "assignment", item.row.id, "read");
}

export async function requireActiveEnrolment(tx: Transaction, userId: string, cohortId: string) {
  const [enrolment] = await tx.select({ id: cohortEnrolments.id }).from(cohortEnrolments).where(and(
    eq(cohortEnrolments.cohortId, cohortId), eq(cohortEnrolments.userId, userId), eq(cohortEnrolments.status, "ACTIVE"),
  ));
  if (!enrolment) throw new ApiError("FORBIDDEN", "An active enrolment is required.");
}

export function assertWorkOpen(scope: Awaited<ReturnType<typeof lockWork>>) {
  if (!scope.released || scope.row.lifecycle !== "PUBLISHED" || scope.session.status === "CANCELLED" ||
      (scope.lifecycle !== "ACTIVE" && scope.lifecycle !== "UPCOMING")) {
    throw new ApiError("CONFLICT", "This assignment is closed to new work.");
  }
  const late = scope.late;
  if (late && !scope.row.allowLate) throw new ApiError("CONFLICT", "The deadline has passed.");
  if (!scope.revision) throw missingRevision();
  return { revision: scope.revision, late };
}

export async function submissionById(db: Database | Transaction, id: string, owner?: string) {
  const [row] = await db.select().from(submissions).where(and(eq(submissions.id, id), owner ? eq(submissions.userId, owner) : undefined));
  if (!row) throw missingSubmission();
  return row;
}

export async function lockOwnDraft(tx: Transaction, owner: string, submissionId: string) {
  const observed = await submissionById(tx, submissionId, owner);
  const scope = await lockWork(tx, observed.assignmentId);
  await requireActiveEnrolment(tx, owner, scope.cohortId);
  const { revision, late } = assertWorkOpen(scope);
  const [row] = await tx.select().from(submissions).where(eq(submissions.id, submissionId)).for("no key update");
  if (row.status !== "DRAFT") throw new ApiError("CONFLICT", "Only a draft can be changed.");
  if (row.revisionId !== revision.id) throw new ApiError("CONFLICT", "Refresh the draft to the current assignment revision before continuing.");
  return { row, scope, revision, late };
}
