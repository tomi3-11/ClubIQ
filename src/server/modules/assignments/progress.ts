import "server-only";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Access } from "@/server/auth/access";
import type { Database } from "@/server/db";
import { assignments, assignmentRevisions, clubMemberships, clubSessions, cohortEnrolments, cohortRoadmaps, roadmapWeeks, submissions, tracks, users } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import type { PageFilter } from "@/server/modules/admissions/input";
import { released } from "./access";
import { attemptInfo, type Submission } from "./submissions";

function applicable(db: Database, cohortId: string, filter: { track?: string; week?: number; assignmentIds?: string[] }) {
  return db.select({
    id: assignments.id, cursorTime: cursorTime(assignments.createdAt).as("cursor_time"), createdAt: assignments.createdAt,
    title: assignments.title, kind: assignmentRevisions.kind, track: tracks.slug, week: roadmapWeeks.weekNumber,
    maxScore: assignmentRevisions.maxScore,
  }).from(assignments).innerJoin(clubSessions, eq(clubSessions.id, assignments.sessionId))
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId)).innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId))
    .innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
    .innerJoin(assignmentRevisions, eq(assignmentRevisions.id, assignments.currentRevisionId)).where(and(
      eq(cohortRoadmaps.cohortId, cohortId), released,
      filter.track ? eq(tracks.slug, filter.track) : undefined, filter.week ? eq(roadmapWeeks.weekNumber, filter.week) : undefined,
      filter.assignmentIds ? inArray(assignments.id, filter.assignmentIds) : undefined,
    )).as("applicable");
}

function progressStatus(status: Submission["status"] | undefined) {
  switch (status) {
    case undefined: return "NOT_STARTED";
    case "REVIEW_PENDING":
    case "EVALUATING":
    case "EVALUATION_FAILED": return "PENDING";
    default: return status;
  }
}

export async function ownProgress(db: Database, access: Access, cohortId: string, filter: PageFilter & { track?: string; assignmentIds?: string[] }) {
  const actor = await access.policy().requireMember();
  // Progress is personal, including for leaders who participate as students.
  const [enrolment] = await db.select({ id: cohortEnrolments.id }).from(cohortEnrolments).where(and(
    eq(cohortEnrolments.userId, actor.userId), eq(cohortEnrolments.cohortId, cohortId),
    inArray(cohortEnrolments.status, ["ACTIVE", "COMPLETED"]),
  ));
  if (!enrolment) throw new ApiError("FORBIDDEN", "An eligible cohort enrolment is required.");
  const t = applicable(db, cohortId, filter);
  const [rows, [counts]] = await Promise.all([
    db.select().from(t).where(beforeCursor(t.createdAt, t.id, filter.after)).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1),
    db.select({ total: count() }).from(t),
  ]);
  const { page, nextCursor } = timePage(rows, filter.limit);
  const summaries = page.length ? await db.select({
    row: submissions,
    bestScore: sql<number | null>`max(${submissions.finalScore}) over(partition by ${submissions.assignmentId})`,
  }).from(submissions).where(and(
    eq(submissions.userId, actor.userId), inArray(submissions.assignmentId, page.map(({ id }) => id)),
  )).orderBy(desc(submissions.attemptNumber)) : [];
  const latest = Map.groupBy(summaries, ({ row }) => row.assignmentId);
  return {
    data: page.map(({ id, title, kind, track, week, maxScore }) => {
      const summary = latest.get(id)?.[0];
      return { assignmentId: id, title, kind, track, week, maxScore, status: progressStatus(summary?.row.status),
        latestAttempt: summary ? attemptInfo(summary.row) : null, bestScore: summary?.bestScore ?? null };
    }),
    nextCursor, applicableAssignments: counts.total,
  };
}

export async function cohortProgress(db: Database, access: Access, cohortId: string, filter: PageFilter & { track?: string; week?: number }) {
  await access.policy().requireLeader();
  const work = applicable(db, cohortId, filter);
  const r = cohortEnrolments;
  const [rows, [counts]] = await Promise.all([
    db.select({ id: r.id, cursorTime: cursorTime(r.enrolledAt), userId: r.userId, name: users.name, status: r.status }).from(r)
      .innerJoin(users, eq(users.id, r.userId)).innerJoin(clubMemberships, eq(clubMemberships.userId, r.userId))
      .where(and(
        eq(r.cohortId, cohortId), eq(clubMemberships.status, "ACTIVE"), inArray(r.status, ["ACTIVE", "COMPLETED"]),
        beforeCursor(r.enrolledAt, r.id, filter.after),
      )).orderBy(desc(r.enrolledAt), desc(r.id)).limit(filter.limit + 1),
    db.select({ total: count() }).from(work),
  ]);
  const { page, nextCursor } = timePage(rows, filter.limit);
  const byUser = page.length ? await db.select({
    userId: submissions.userId,
    submitted: sql<number>`count(distinct ${submissions.assignmentId}) filter (where ${submissions.submittedAt} is not null)::int`,
    graded: sql<number>`count(distinct ${submissions.assignmentId}) filter (where ${submissions.status} = 'GRADED')::int`,
    drafted: sql<number>`count(distinct ${submissions.assignmentId}) filter (where ${submissions.status} = 'DRAFT')::int`,
  }).from(submissions).innerJoin(work, eq(work.id, submissions.assignmentId))
    .where(inArray(submissions.userId, page.map(({ userId }) => userId))).groupBy(submissions.userId) : [];
  const summary = new Map(byUser.map((row) => [row.userId, row]));
  return {
    data: page.map(({ userId, name, status }) => {
      const current = summary.get(userId);
      return { userId, displayName: name, enrolmentStatus: status, applicable: counts.total,
        submitted: current?.submitted ?? 0, graded: current?.graded ?? 0, drafted: current?.drafted ?? 0 };
    }),
    nextCursor,
  };
}
