import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvents } from "@/server/db/audit";
import { attendance, clubMemberships, clubSessions, cohortEnrolments, cohortRoadmaps, tracks, users } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow, lockCohort } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import type { attendanceRecords, ownAttendanceQuery } from "./input";

type Record = typeof attendance.$inferSelect;

async function session(db: Database | Transaction, id: string) {
  const [row] = await db.select({ cohortId: cohortRoadmaps.cohortId }).from(clubSessions)
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId)).where(eq(clubSessions.id, id));
  if (!row) throw new ApiError("NOT_FOUND", "The session was not found.");
  return row;
}

function dto(record: Record) {
  return { id: record.id, sessionId: record.sessionId, status: record.status, note: record.note, version: record.version };
}

export async function roster(db: Database, access: Access, sessionId: string, filter: PageFilter) {
  await access.policy().requireLeader();
  const { cohortId } = await session(db, sessionId);
  const t = cohortEnrolments;
  const eligible = and(eq(clubMemberships.status, "ACTIVE"), inArray(t.status, ["ACTIVE", "COMPLETED"]));
  const rows = await db.select({
    id: t.id, cursorTime: cursorTime(t.enrolledAt), userId: t.userId, name: users.name, record: attendance,
    eligible: sql<boolean>`coalesce(${eligible}, false)`,
  }).from(t).innerJoin(users, eq(users.id, t.userId)).leftJoin(clubMemberships, eq(clubMemberships.userId, t.userId))
    .leftJoin(attendance, and(eq(attendance.userId, t.userId), eq(attendance.sessionId, sessionId)))
    .where(and(eq(t.cohortId, cohortId), or(eligible, isNotNull(attendance.id)), beforeCursor(t.enrolledAt, t.id, filter.after)))
    .orderBy(desc(t.enrolledAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ userId, name, record, eligible }) => ({
    userId, displayName: name, eligible, attendance: record ? dto(record) : null,
  })), nextCursor };
}

export async function recordAttendance(
  db: Database, access: Access, sessionId: string, input: z.output<typeof attendanceRecords>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { cohortId } = await session(tx, sessionId);
    await lockCohort(tx, cohortId);
    const [current] = await tx.select({ id: clubSessions.id }).from(clubSessions)
      .where(eq(clubSessions.id, sessionId)).for("no key update");
    if (!current) throw new ApiError("NOT_FOUND", "The session was not found.");
    const ids = input.records.map(({ userId }) => userId);
    const eligible = await tx.select({ userId: cohortEnrolments.userId }).from(cohortEnrolments)
      .innerJoin(clubMemberships, eq(clubMemberships.userId, cohortEnrolments.userId)).where(and(
        eq(cohortEnrolments.cohortId, cohortId), inArray(cohortEnrolments.userId, ids),
        eq(clubMemberships.status, "ACTIVE"), inArray(cohortEnrolments.status, ["ACTIVE", "COMPLETED"]),
      ));
    if (eligible.length !== ids.length) throw new ApiError("VALIDATION_ERROR", "Attendance requires eligible members on this cohort roster.");
    const prior = await tx.select().from(attendance).where(and(eq(attendance.sessionId, sessionId), inArray(attendance.userId, ids)));
    const known = new Map(prior.map((row) => [row.userId, row]));
    for (const { userId, version } of input.records) {
      if (known.get(userId)?.version !== version) throw staleRecord();
    }
    const rows = await tx.insert(attendance).values(input.records.map(({ userId, status, note }) => ({
      sessionId, userId, status, note: note === undefined ? known.get(userId)?.note : note, recordedByUserId: actor.userId,
    }))).onConflictDoUpdate({
      target: [attendance.sessionId, attendance.userId], set: {
        status: sql`excluded.status`, note: sql`excluded.note`, recordedByUserId: actor.userId,
        version: sql`${attendance.version} + 1`, updatedAt: databaseNow,
      },
    }).returning();
    await recordAuditEvents(tx, rows.map((row) => ({
        actorUserId: actor.userId, action: "attendance.record", resourceType: "attendance", resourceId: row.id, requestId,
        safeMetadata: { sessionId, userId: row.userId, oldStatus: known.get(row.userId)?.status ?? null, newStatus: row.status },
    })));
    return rows.map((row) => ({ ...dto(row), userId: row.userId }));
  });
}

export async function ownAttendance(
  db: Database, access: Access, filter: PageFilter & Omit<z.output<typeof ownAttendanceQuery>, "cursor">,
) {
  const member = await access.policy().requireMember();
  const t = attendance;
  const rows = await db.select({
    id: t.id, cursorTime: cursorTime(t.createdAt), record: t, title: clubSessions.title, startsAt: clubSessions.startsAt,
    cohortId: cohortRoadmaps.cohortId, track: tracks.slug,
  }).from(t).innerJoin(clubSessions, eq(clubSessions.id, t.sessionId))
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId))
    .innerJoin(cohortEnrolments, and(eq(cohortEnrolments.cohortId, cohortRoadmaps.cohortId), eq(cohortEnrolments.userId, t.userId)))
    .where(and(
      eq(t.userId, member.userId), eq(clubSessions.visibility, "PUBLISHED"),
      inArray(cohortEnrolments.status, ["ACTIVE", "COMPLETED"]),
      filter.cohortId ? eq(cohortRoadmaps.cohortId, filter.cohortId) : undefined,
      filter.track ? eq(tracks.slug, filter.track) : undefined,
      beforeCursor(t.createdAt, t.id, filter.after),
    )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return {
    data: page.map(({ record, title, startsAt, cohortId, track }) => ({
      ...dto(record), session: { id: record.sessionId, title, startsAt: startsAt.toISOString(), cohortId, track },
    })), nextCursor,
  };
}

export async function attendanceTotals(db: Database, sessionIds: string[]) {
  const totals = new Map<string, { PRESENT: number; ABSENT: number; EXCUSED: number; LATE: number }>();
  for (const session of sessionIds) totals.set(session, { PRESENT: 0, ABSENT: 0, EXCUSED: 0, LATE: 0 });
  if (sessionIds.length) {
    const rows = await db.select({ session: attendance.sessionId, status: attendance.status, total: count() }).from(attendance)
      .where(inArray(attendance.sessionId, sessionIds)).groupBy(attendance.sessionId, attendance.status)
      .orderBy(asc(attendance.sessionId));
    for (const row of rows) totals.get(row.session)![row.status] = row.total;
  }
  return totals;
}
