import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { clubSessions, cohortRoadmaps, cohorts, roadmapRevisions, roadmaps, roadmapSessionTemplates, roadmapWeeks, tracks } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { afterCursor, beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow, lockCohort, missingCohort, type Cohort } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import type { attachRoadmap, editSession, newSession, sessionQuery, SessionSlot } from "./input";
import { loadCurricula, lockTrack, pinnedRevision, trackInfo } from "./roadmaps";

type Pin = typeof cohortRoadmaps.$inferSelect;
type Session = typeof clubSessions.$inferSelect;
const missingSession = () => new ApiError("NOT_FOUND", "The session was not found.");
const missingPin = () => new ApiError("NOT_FOUND", "The cohort roadmap was not found.");

function sessionDto(row: Session, cohortId: string) {
  return {
    id: row.id, cohortId, cohortRoadmapId: row.cohortRoadmapId, weekId: row.weekId, templateId: row.templateId,
    title: row.title, description: row.description, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(),
    location: row.location, status: row.status, visibility: row.visibility, version: row.version,
  };
}

function assertOpenSchedule(cohort: Cohort) {
  if (cohort.lifecycle === "COMPLETED" || cohort.lifecycle === "ARCHIVED") {
    throw new ApiError("CONFLICT", "This cohort is closed to scheduling.");
  }
}

function validateScheduleDate(start: Date, end: Date) {
  if (start >= end) throw new ApiError("VALIDATION_ERROR", "The session must end after its start.");
}

async function insertSlots(tx: Transaction, pin: Pin, slots: SessionSlot[]) {
  if (!slots.length) return [];
  const weeks = await tx.select({ id: roadmapWeeks.id }).from(roadmapWeeks).where(and(
    eq(roadmapWeeks.revisionId, pin.revisionId), inArray(roadmapWeeks.id, slots.map((slot) => slot.weekId)),
  ));
  const templateIds = slots.flatMap((slot) => slot.templateId ? [slot.templateId] : []);
  const templates = templateIds.length ? await tx.select({ id: roadmapSessionTemplates.id, weekId: roadmapSessionTemplates.weekId })
    .from(roadmapSessionTemplates).where(inArray(roadmapSessionTemplates.id, templateIds)) : [];
  const weekIds = new Set(weeks.map(({ id }) => id));
  const templateWeeks = new Map(templates.map(({ id, weekId }) => [id, weekId]));
  for (const slot of slots) {
    validateScheduleDate(slot.startsAt, slot.endsAt);
    if (!weekIds.has(slot.weekId) || (slot.templateId && templateWeeks.get(slot.templateId) !== slot.weekId)) {
      throw new ApiError("VALIDATION_ERROR", "The session week and template must belong to the pinned roadmap revision.");
    }
  }
  return tx.insert(clubSessions).values(slots.map((slot) => ({
    ...slot, cohortRoadmapId: pin.id, revisionId: pin.revisionId,
  }))).returning();
}

export async function attach(
  db: Database, access: Access, cohortId: string, input: z.output<typeof attachRoadmap>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const cohort = await lockCohort(tx, cohortId);
    assertOpenSchedule(cohort);
    const [selection] = await tx.select({ revision: roadmapRevisions, road: roadmaps }).from(roadmapRevisions)
      .innerJoin(roadmaps, eq(roadmaps.id, roadmapRevisions.roadmapId)).where(eq(roadmapRevisions.id, input.revisionId));
    if (!selection) throw new ApiError("NOT_FOUND", "The roadmap revision was not found.");
    const track = await lockTrack(tx, selection.road.trackId);
    if (selection.revision.status !== "PUBLISHED" || track.archivedAt || selection.road.archivedAt) {
      throw new ApiError("CONFLICT", "Choose a published revision from an active track.");
    }
    const [existing] = await tx.select().from(cohortRoadmaps).where(and(
      eq(cohortRoadmaps.trackId, selection.road.trackId), eq(cohortRoadmaps.cohortId, cohortId),
    )).for("no key update");
    if (existing) {
      const [session] = await tx.select({ id: clubSessions.id }).from(clubSessions)
        .where(eq(clubSessions.cohortRoadmapId, existing.id)).limit(1);
      if (session) throw new ApiError("CONFLICT", "This cohort roadmap already has scheduled sessions.");
    }
    const fields = { roadmapId: selection.road.id, revisionId: selection.revision.id, assignedByUserId: actor.userId };
    const [pin] = existing ? await tx.update(cohortRoadmaps).set({
      ...fields, version: existing.version + 1, updatedAt: databaseNow, assignedAt: databaseNow,
    }).where(eq(cohortRoadmaps.id, existing.id)).returning()
      : await tx.insert(cohortRoadmaps).values({ ...fields, cohortId, trackId: track.id }).returning();
    const schedule = await insertSlots(tx, pin, input.sessions ?? []);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "cohort_roadmap.attach", resourceType: "cohort_roadmap", resourceId: pin.id,
      requestId, safeMetadata: { cohortId, oldRevisionId: existing?.revisionId ?? null, revisionId: pin.revisionId, sessionsCreated: schedule.length },
    });
    return {
      id: pin.id, cohortId, track: trackInfo(track), revision: pinnedRevision(selection.revision), version: pin.version,
      sessions: schedule.map((session) => sessionDto(session, cohortId)),
    };
  });
}

export async function listPinned(db: Database, access: Access, cohortId: string, filter: PageFilter, leader = false) {
  if (leader) await access.policy().requireLeader();
  else await access.policy().requireCohortAccess(cohortId, "read");
  const [cohort] = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, cohortId));
  if (!cohort) throw missingCohort();
  const t = cohortRoadmaps;
  const rows = await db.select({
    id: t.id, cursorTime: cursorTime(t.createdAt), pin: t, track: tracks, revision: roadmapRevisions,
    sessionCount: leader ? sql<number>`(select count(*)::int from ${clubSessions} where cohort_roadmap_id = ${t.id})` : sql<number>`0`,
  }).from(t).innerJoin(tracks, eq(tracks.id, t.trackId)).innerJoin(roadmapRevisions, eq(roadmapRevisions.id, t.revisionId))
    .where(and(eq(t.cohortId, cohortId), beforeCursor(t.createdAt, t.id, filter.after)))
    .orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  const curricula = await loadCurricula(db, page.map(({ revision }) => revision.id));
  return {
    data: page.map(({ pin, track, revision, sessionCount }) => ({
      id: pin.id, cohortId, track: trackInfo(track), revision: pinnedRevision(revision), weeks: curricula.get(revision.id) ?? [],
      ...(leader ? { roadmapId: pin.roadmapId, assignedByUserId: pin.assignedByUserId,
        assignedAt: pin.assignedAt.toISOString(), version: pin.version, sessionCount } : {}),
    })),
    nextCursor,
  };
}

export async function listSessions(db: Database, access: Access, cohortId: string,
  filter: PageFilter & Omit<z.output<typeof sessionQuery>, "cursor"> & {
    publishedOnly?: boolean; earliestFirst?: boolean; visibility?: Session["visibility"];
  },
) {
  const actor = await access.policy().requireCohortAccess(cohortId, "read");
  const [cohort] = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, cohortId));
  if (!cohort) throw missingCohort();
  const t = clubSessions;
  const order = filter.earliestFirst ? asc : desc;
  const cursor = filter.earliestFirst ? afterCursor : beforeCursor;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.startsAt), row: t, track: tracks, week: roadmapWeeks.weekNumber })
    .from(t).innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, t.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId)).innerJoin(roadmapWeeks, eq(roadmapWeeks.id, t.weekId))
    .where(and(
      eq(cohortRoadmaps.cohortId, cohortId),
      actor.role === "LEADER" && !filter.publishedOnly ? undefined : eq(t.visibility, "PUBLISHED"),
      filter.visibility ? eq(t.visibility, filter.visibility) : undefined,
      filter.track ? eq(tracks.slug, filter.track) : undefined,
      filter.week ? eq(roadmapWeeks.weekNumber, filter.week) : undefined,
      filter.status ? eq(t.status, filter.status) : undefined,
      filter.from ? gte(t.startsAt, filter.from) : undefined,
      filter.to ? lt(t.startsAt, filter.to) : undefined,
      cursor(t.startsAt, t.id, filter.after),
    )).orderBy(order(t.startsAt), order(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, track, week }) => ({ ...sessionDto(row, cohortId), track: trackInfo(track), week })), nextCursor };
}

async function sessionRow(db: Database | Transaction, id: string) {
  const [item] = await db.select({ row: clubSessions, pin: cohortRoadmaps, track: tracks, week: roadmapWeeks.weekNumber }).from(clubSessions)
    .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
    .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId)).innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
    .where(eq(clubSessions.id, id));
  if (!item) throw missingSession();
  return item;
}

export async function getSession(db: Database, access: Access, id: string) {
  const item = await sessionRow(db, id);
  await access.policy({
    async resource() { return { visibility: item.row.visibility === "PUBLISHED" ? "cohort" : "leader", cohortId: item.pin.cohortId }; },
  }).requireResourceAccess("session", id, "read");
  return { ...sessionDto(item.row, item.pin.cohortId), track: trackInfo(item.track), week: item.week };
}

export async function createSession(db: Database, access: Access, cohortId: string, input: z.output<typeof newSession>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const cohort = await lockCohort(tx, cohortId);
    assertOpenSchedule(cohort);
    const [pin] = await tx.select().from(cohortRoadmaps).where(and(
      eq(cohortRoadmaps.id, input.cohortRoadmapId), eq(cohortRoadmaps.cohortId, cohortId),
    ));
    if (!pin) throw missingPin();
    const [row] = await insertSlots(tx, pin, [input]);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "session.create", resourceType: "session", resourceId: row.id,
      requestId, safeMetadata: { cohortId, cohortRoadmapId: pin.id },
    });
    return sessionDto(row, cohortId);
  });
}

export async function updateSession(db: Database, access: Access, id: string, input: z.output<typeof editSession>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const item = await sessionRow(tx, id);
    const cohort = await lockCohort(tx, item.pin.cohortId);
    const [current] = await tx.select().from(clubSessions).where(eq(clubSessions.id, id)).for("no key update");
    if (!current) throw missingSession();
    if (current.version !== input.version) throw staleRecord();
    const datesChanged = Boolean(
      (input.startsAt && input.startsAt.getTime() !== current.startsAt.getTime())
      || (input.endsAt && input.endsAt.getTime() !== current.endsAt.getTime()));
    if (datesChanged || (current.visibility === "DRAFT" && input.visibility === "PUBLISHED")) assertOpenSchedule(cohort);
    if (current.status !== "PLANNED" && (datesChanged || (input.status && input.status !== current.status))) {
      throw new ApiError("CONFLICT", "Completed or cancelled sessions cannot be rescheduled or reopened.");
    }
    validateScheduleDate(input.startsAt ?? current.startsAt, input.endsAt ?? current.endsAt);
    const [saved] = await tx.update(clubSessions).set({ ...input, version: current.version + 1, updatedAt: databaseNow })
      .where(eq(clubSessions.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "session.update", resourceType: "session", resourceId: id, requestId,
      safeMetadata: {
        oldStatus: current.status, newStatus: saved.status, oldVisibility: current.visibility, newVisibility: saved.visibility,
        ...(datesChanged ? { oldStart: current.startsAt.toISOString(), newStart: saved.startsAt.toISOString() } : {}),
      },
    });
    return sessionDto(saved, cohort.id);
  });
}
