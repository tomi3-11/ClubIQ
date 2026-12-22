import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { roadmapRevisions, roadmaps, roadmapSessionTemplates, roadmapWeeks, tracks } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import type { editRevision, editTrack, newRoadmap, newTrack, Week } from "./input";

type Roadmap = typeof roadmaps.$inferSelect;
type Revision = typeof roadmapRevisions.$inferSelect;
type Track = typeof tracks.$inferSelect;
const missingRoadmap = () => new ApiError("NOT_FOUND", "The roadmap was not found.");
const missingTrack = () => new ApiError("NOT_FOUND", "The track was not found.");
const missingRevision = () => new ApiError("NOT_FOUND", "The roadmap revision was not found.");

export function trackInfo(track: Track) {
  return { id: track.id, slug: track.slug, name: track.name, description: track.description, sortOrder: track.sortOrder };
}

function trackAdmin(track: Track) {
  return { ...trackInfo(track), archivedAt: track.archivedAt?.toISOString() ?? null, version: track.version };
}

function roadmapAdmin(row: Roadmap) {
  return {
    id: row.id, slug: row.slug, trackId: row.trackId, title: row.title, summary: row.summary,
    currentPublicRevisionId: row.currentPublicRevisionId, archivedAt: row.archivedAt?.toISOString() ?? null, version: row.version,
  };
}

function revisionInfo(row: Revision) {
  return {
    id: row.id, revisionNumber: row.revisionNumber, title: row.title, summary: row.summary,
    publishedAt: row.publishedAt?.toISOString() ?? null,
  };
}

function revisionAdmin(row: Revision) {
  return {
    ...revisionInfo(row), roadmapId: row.roadmapId, status: row.status,
    publishedByUserId: row.publishedByUserId, version: row.version,
  };
}

export async function listTracks(db: Database, access: Access, filter: PageFilter & { archived?: boolean }) {
  await access.policy().requireLeader();
  const t = tracks;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), track: t }).from(t).where(and(
    filter.archived === undefined ? undefined : filter.archived ? isNotNull(t.archivedAt) : isNull(t.archivedAt),
    beforeCursor(t.createdAt, t.id, filter.after),
  )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ track }) => trackAdmin(track)), nextCursor };
}

export async function createTrack(db: Database, access: Access, input: z.output<typeof newTrack>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const [track] = await tx.insert(tracks).values(input).onConflictDoNothing({ target: tracks.slug }).returning();
    if (!track) throw new ApiError("CONFLICT", "This track slug is already in use.");
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "track.create", resourceType: "track", resourceId: track.id, requestId });
    return trackAdmin(track);
  });
}

export async function lockTrack(tx: Transaction, id: string) {
  const [track] = await tx.select().from(tracks).where(eq(tracks.id, id)).for("no key update");
  if (!track) throw missingTrack();
  return track;
}

export async function updateTrack(db: Database, access: Access, id: string, input: z.output<typeof editTrack>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const track = await lockTrack(tx, id);
    if (track.version !== input.version) throw staleRecord();
    const { archived, ...changes } = input;
    const [updated] = await tx.update(tracks).set({
      ...changes, archivedAt: archived === undefined ? undefined : archived ? track.archivedAt ?? databaseNow : null,
      updatedAt: databaseNow, version: track.version + 1,
    }).where(eq(tracks.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "track.update", resourceType: "track", resourceId: id, requestId,
      safeMetadata: { archived: Boolean(updated.archivedAt) },
    });
    return trackAdmin(updated);
  });
}

async function captureRoadmap(db: Database | Transaction, id: string) {
  const [row] = await db.select().from(roadmaps).where(eq(roadmaps.id, id));
  if (!row) throw missingRoadmap();
  return row;
}

async function lockRoadmap(tx: Transaction, id: string) {
  const observed = await captureRoadmap(tx, id);
  const track = await lockTrack(tx, observed.trackId);
  const [row] = await tx.select().from(roadmaps).where(eq(roadmaps.id, id)).for("no key update");
  if (!row) throw missingRoadmap();
  return { row, track };
}

export async function listRoadmaps(db: Database, access: Access, filter: PageFilter & { trackId?: string; revisionSummary?: boolean }) {
  await access.policy().requireLeader();
  const t = roadmaps;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t, track: tracks }).from(t)
    .innerJoin(tracks, eq(tracks.id, t.trackId)).where(and(
      filter.trackId ? eq(t.trackId, filter.trackId) : undefined,
      beforeCursor(t.createdAt, t.id, filter.after),
    )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  const revisionSummaries = filter.revisionSummary && page.length ? await db.select({
    id: roadmapRevisions.id, roadmapId: roadmapRevisions.roadmapId, revisionNumber: roadmapRevisions.revisionNumber,
    status: roadmapRevisions.status, weekCount: count(roadmapWeeks.id),
  }).from(roadmapRevisions).leftJoin(roadmapWeeks, eq(roadmapWeeks.revisionId, roadmapRevisions.id))
    .where(and(
      inArray(roadmapRevisions.roadmapId, page.map(({ id }) => id)),
      or(eq(roadmapRevisions.status, "DRAFT"),
        inArray(roadmapRevisions.id, page.flatMap(({ row }) => row.currentPublicRevisionId ?? []))),
    )).groupBy(roadmapRevisions.id) : [];
  const byRoadmap = Map.groupBy(revisionSummaries, (row) => row.roadmapId);
  return { data: page.map(({ row, track }) => {
    const revisions = byRoadmap.get(row.id) ?? [];
    return {
      ...roadmapAdmin(row), track: trackInfo(track),
      ...(filter.revisionSummary ? { trackArchived: Boolean(track.archivedAt),
        currentRevision: revisions.find((item) => item.id === row.currentPublicRevisionId) ?? null,
        draft: revisions.find((item) => item.status === "DRAFT") ?? null } : {}),
    };
  }), nextCursor };
}

export async function rolloutRevisions(db: Database, access: Access) {
  await access.policy().requireLeader();
  const rows = await db.select({ revision: roadmapRevisions, track: tracks, roadmapSlug: roadmaps.slug }).from(roadmapRevisions)
    .innerJoin(roadmaps, eq(roadmaps.id, roadmapRevisions.roadmapId)).innerJoin(tracks, eq(tracks.id, roadmaps.trackId))
    .where(and(eq(roadmapRevisions.status, "PUBLISHED"), isNull(tracks.archivedAt), isNull(roadmaps.archivedAt)))
    .orderBy(asc(tracks.sortOrder), asc(tracks.name), asc(roadmaps.slug), desc(roadmapRevisions.revisionNumber));
  return rows.map(({ revision, track, roadmapSlug }) => ({
    ...revisionInfo(revision), track: trackInfo(track), roadmapId: revision.roadmapId, roadmapSlug,
  }));
}

export async function getRoadmap(db: Database, access: Access, id: string, filter: PageFilter & { status?: Revision["status"] }) {
  await access.policy().requireLeader();
  const roadmap = await captureRoadmap(db, id);
  const t = roadmapRevisions;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t }).from(t).where(and(
    eq(t.roadmapId, id), filter.status ? eq(t.status, filter.status) : undefined,
    beforeCursor(t.createdAt, t.id, filter.after),
  )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { ...roadmapAdmin(roadmap), revisions: page.map(({ row }) => revisionAdmin(row)), revisionsNextCursor: nextCursor };
}

export async function createRoadmap(db: Database, access: Access, input: z.output<typeof newRoadmap>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const track = await lockTrack(tx, input.trackId);
    if (track.archivedAt) throw new ApiError("CONFLICT", "This track is archived.");
    const [roadmap] = await tx.insert(roadmaps).values(input).onConflictDoNothing({ target: roadmaps.slug }).returning();
    if (!roadmap) throw new ApiError("CONFLICT", "This roadmap slug is already in use.");
    const [draft] = await tx.insert(roadmapRevisions).values({
      roadmapId: roadmap.id, revisionNumber: 1, title: roadmap.title, summary: roadmap.summary,
    }).returning();
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "roadmap.create", resourceType: "roadmap", resourceId: roadmap.id, requestId });
    return { ...roadmapAdmin(roadmap), draft: revisionAdmin(draft) };
  });
}

export async function loadCurricula(db: Database | Transaction, revisionIds: string[]) {
  const rows = revisionIds.length ? await db.select().from(roadmapWeeks)
    .where(inArray(roadmapWeeks.revisionId, revisionIds)).orderBy(asc(roadmapWeeks.weekNumber)) : [];
  const templates = rows.length ? await db.select().from(roadmapSessionTemplates)
    .where(inArray(roadmapSessionTemplates.weekId, rows.map(({ id }) => id)))
    .orderBy(asc(roadmapSessionTemplates.position)) : [];
  const byWeek = Map.groupBy(templates, (template) => template.weekId);
  const grouped = Map.groupBy(rows, (week) => week.revisionId);
  return new Map([...grouped].map(([revisionId, weeks]) => [revisionId,
    weeks.map(({ id, weekNumber, title, phase, objectives, milestone, resources }) => ({
      id, weekNumber, title, phase, objectives, milestone, resources,
      templates: (byWeek.get(id) ?? []).map((template) => ({
        id: template.id, position: template.position, title: template.title, description: template.description,
        objectives: template.objectives, suggestedWeekday: template.suggestedWeekday,
        suggestedDurationMinutes: template.suggestedDurationMinutes,
      })),
    })),
  ]));
}

export async function loadWeeks(db: Database | Transaction, revisionId: string) {
  return (await loadCurricula(db, [revisionId])).get(revisionId) ?? [];
}

async function insertWeeks(tx: Transaction, revisionId: string, weeks: Week[]) {
  if (!weeks.length) return;
  const inserted = await tx.insert(roadmapWeeks).values(weeks.map(({ weekNumber, title, phase, objectives, milestone, resources }) => ({
    revisionId, weekNumber, title, phase, objectives, milestone, resources,
  }))).returning({ id: roadmapWeeks.id, weekNumber: roadmapWeeks.weekNumber });
  const ids = new Map(inserted.map((week) => [week.weekNumber, week.id]));
  const templates = weeks.flatMap((week) => week.templates.map((template) => ({
    weekId: ids.get(week.weekNumber)!, position: template.position, title: template.title, description: template.description,
    objectives: template.objectives, suggestedWeekday: template.suggestedWeekday, suggestedDurationMinutes: template.suggestedDurationMinutes,
  })));
  if (templates.length) await tx.insert(roadmapSessionTemplates).values(templates);
}

function ordered(weeks: Week[]) {
  return weeks.every((week, index) => week.weekNumber === index + 1 &&
    week.templates.every((template, position) => template.position === position + 1));
}

async function captureRevision(db: Database | Transaction, id: string) {
  const [revision] = await db.select().from(roadmapRevisions).where(eq(roadmapRevisions.id, id));
  if (!revision) throw missingRevision();
  return revision;
}

async function lockDraft(tx: Transaction, id: string, version: number) {
  const observed = await captureRevision(tx, id);
  const { row: roadmap, track } = await lockRoadmap(tx, observed.roadmapId);
  const [revision] = await tx.select().from(roadmapRevisions).where(eq(roadmapRevisions.id, id)).for("no key update");
  if (!revision) throw missingRevision();
  if (revision.version !== version) throw staleRecord();
  if (revision.status !== "DRAFT" || track.archivedAt || roadmap.archivedAt) {
    throw new ApiError("CONFLICT", "Only a draft in an active track can be edited or published.");
  }
  return { revision, roadmap };
}

export async function getRevision(db: Database, access: Access, id: string) {
  await access.policy().requireLeader();
  const row = await captureRevision(db, id);
  return { ...revisionAdmin(row), prerequisites: row.prerequisites, weeks: await loadWeeks(db, id) };
}

export async function updateRevision(db: Database, access: Access, id: string, input: z.output<typeof editRevision>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision } = await lockDraft(tx, id, input.version);
    if (!ordered(input.weeks)) throw new ApiError("VALIDATION_ERROR", "Week and template positions must start at one and be consecutive.");
    const weekIds = tx.select({ id: roadmapWeeks.id }).from(roadmapWeeks).where(eq(roadmapWeeks.revisionId, id));
    await tx.delete(roadmapSessionTemplates).where(inArray(roadmapSessionTemplates.weekId, weekIds));
    await tx.delete(roadmapWeeks).where(eq(roadmapWeeks.revisionId, id));
    await insertWeeks(tx, id, input.weeks);
    const [saved] = await tx.update(roadmapRevisions).set({
      title: input.title, summary: input.summary, prerequisites: input.prerequisites,
      updatedAt: databaseNow, version: revision.version + 1,
    }).where(eq(roadmapRevisions.id, id)).returning();
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "roadmap_revision.edit", resourceType: "roadmap_revision", resourceId: id, requestId });
    return { ...revisionAdmin(saved), prerequisites: saved.prerequisites, weeks: await loadWeeks(tx, id) };
  });
}

export async function createDraft(db: Database, access: Access, roadmapId: string, sourceId: string | undefined, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { row: roadmap, track } = await lockRoadmap(tx, roadmapId);
    if (track.archivedAt || roadmap.archivedAt) throw new ApiError("CONFLICT", "This roadmap is archived.");
    const [existing] = await tx.select().from(roadmapRevisions).where(eq(roadmapRevisions.roadmapId, roadmapId))
      .orderBy(desc(roadmapRevisions.revisionNumber)).limit(1);
    if (existing?.status === "DRAFT") throw new ApiError("CONFLICT", "This roadmap already has a draft.");
    const [source] = await tx.select().from(roadmapRevisions).where(and(
      eq(roadmapRevisions.roadmapId, roadmapId), eq(roadmapRevisions.status, "PUBLISHED"),
      (sourceId ?? roadmap.currentPublicRevisionId) ? eq(roadmapRevisions.id, sourceId ?? roadmap.currentPublicRevisionId!) : undefined,
    )).orderBy(desc(roadmapRevisions.revisionNumber)).limit(1);
    if (!source) throw missingRevision();
    const [draft] = await tx.insert(roadmapRevisions).values({
      roadmapId, revisionNumber: (existing?.revisionNumber ?? 0) + 1, title: source.title, summary: source.summary, prerequisites: source.prerequisites,
    }).returning();
    const old = await loadWeeks(tx, source.id);
    await insertWeeks(tx, draft.id, old);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "roadmap_revision.draft", resourceType: "roadmap_revision", resourceId: draft.id,
      requestId, safeMetadata: { sourceRevisionId: source.id },
    });
    return { ...revisionAdmin(draft), prerequisites: draft.prerequisites, weeks: await loadWeeks(tx, draft.id) };
  });
}

export async function publishRevision(db: Database, access: Access, id: string, version: number, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision, roadmap } = await lockDraft(tx, id, version);
    const weeks = await loadWeeks(tx, id);
    if (!weeks.length || !ordered(weeks) || !weeks.some((week) => week.templates.length > 0) ||
        weeks.some((week) => !week.objectives.length || week.templates.some((item) => !item.objectives.length))) {
      throw new ApiError("VALIDATION_ERROR", "Publication requires ordered weeks with objectives and at least one session template with objectives.");
    }
    const [saved] = await tx.update(roadmapRevisions).set({
      status: "PUBLISHED", publishedAt: databaseNow, publishedByUserId: actor.userId, updatedAt: databaseNow, version: revision.version + 1,
    }).where(eq(roadmapRevisions.id, id)).returning();
    await tx.update(roadmaps).set({
      title: saved.title, summary: saved.summary, currentPublicRevisionId: id, updatedAt: databaseNow, version: roadmap.version + 1,
    }).where(eq(roadmaps.id, roadmap.id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "roadmap_revision.publish", resourceType: "roadmap_revision", resourceId: id,
      requestId, safeMetadata: { roadmapId: roadmap.id, revisionNumber: revision.revisionNumber },
    });
    return { ...revisionAdmin(saved), prerequisites: saved.prerequisites, weeks };
  });
}

export async function unpublishRoadmap(db: Database, access: Access, id: string, version: number, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { row: roadmap } = await lockRoadmap(tx, id);
    if (roadmap.version !== version) throw staleRecord();
    if (!roadmap.currentPublicRevisionId) return roadmapAdmin(roadmap);
    const [saved] = await tx.update(roadmaps).set({
      currentPublicRevisionId: null, updatedAt: databaseNow, version: roadmap.version + 1,
    }).where(eq(roadmaps.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "roadmap.unpublish", resourceType: "roadmap", resourceId: id,
      requestId, safeMetadata: { revisionId: roadmap.currentPublicRevisionId },
    });
    return roadmapAdmin(saved);
  });
}

const publicProjection = {
  id: roadmaps.id, cursorTime: cursorTime(roadmaps.createdAt), road: roadmaps, track: tracks, revision: roadmapRevisions,
};
const visible = and(isNull(roadmaps.archivedAt), isNull(tracks.archivedAt), eq(roadmapRevisions.status, "PUBLISHED"));
const publishedPointer = and(eq(roadmapRevisions.id, roadmaps.currentPublicRevisionId), eq(roadmapRevisions.roadmapId, roadmaps.id));
const publicDto = ({ road, track, revision }: { road: Roadmap; track: Track; revision: Revision }) => ({
  id: road.id, slug: road.slug, title: revision.title, summary: revision.summary, track: trackInfo(track),
  currentRevision: revisionInfo(revision),
});

export async function publicRoadmaps(db: Database, filter: PageFilter & { track?: string; slugs?: string[] }) {
  const rows = await db.select({
    ...publicProjection,
    weekCount: sql<number>`(select count(*)::int from ${roadmapWeeks} where roadmap_revision_id = "roadmap_revisions"."id")`,
    milestoneCount: sql<number>`(select count(*)::int from ${roadmapWeeks} where roadmap_revision_id = "roadmap_revisions"."id" and milestone is not null)`,
  }).from(roadmaps).innerJoin(tracks, eq(tracks.id, roadmaps.trackId)).innerJoin(roadmapRevisions, publishedPointer)
    .where(and(visible, filter.track ? eq(tracks.slug, filter.track) : undefined,
      filter.slugs ? inArray(roadmaps.slug, filter.slugs) : undefined, beforeCursor(roadmaps.createdAt, roadmaps.id, filter.after)))
    .orderBy(desc(roadmaps.createdAt), desc(roadmaps.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map((item) => ({ ...publicDto(item), weekCount: item.weekCount, milestoneCount: item.milestoneCount })), nextCursor };
}

export async function publicRoadmap(db: Database, slug: string) {
  const [item] = await db.select(publicProjection).from(roadmaps).innerJoin(tracks, eq(tracks.id, roadmaps.trackId))
    .innerJoin(roadmapRevisions, publishedPointer).where(and(visible, eq(roadmaps.slug, slug)));
  if (!item) throw missingRoadmap();
  return { ...publicDto(item), prerequisites: item.revision.prerequisites, weeks: await loadWeeks(db, item.revision.id) };
}

export function pinnedRevision(row: Revision) {
  return { ...revisionInfo(row), prerequisites: row.prerequisites };
}
