import "server-only";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { clubSessions, cohortRoadmaps, cohorts, roadmapWeeks, tracks } from "@/server/db/schema";
import { decodeCursor } from "@/server/http/cursor";
import { ApiError } from "@/server/http/errors";
import { timeCursor } from "@/server/http/pagination";
import { getPublicCohort, listPublicCohorts } from "@/server/modules/admissions/cohorts";
import { publicRoadmap, publicRoadmaps } from "@/server/modules/curriculum/roadmaps";
import { springIntake } from "@/shared/programme";

export type PublicRoadmap = Awaited<ReturnType<typeof publicRoadmaps>>["data"][number];
export type PublicCohort = Awaited<ReturnType<typeof listPublicCohorts>>["data"][number];

async function readPublic<T>(query: (db: ReturnType<typeof getDatabase>) => Promise<T>) {
  await connection();
  try {
    return { data: await query(getDatabase(runtimeConfig().databaseUrl)) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return { notFound: true as const };
    return { unavailable: true as const };
  }
}

export function pageCursor(cursor: string | string[] | undefined) {
  if (typeof cursor !== "string") return undefined;
  try {
    return decodeCursor(cursor, timeCursor);
  } catch (error) {
    if (error instanceof ApiError && error.code === "VALIDATION_ERROR") return undefined;
    throw error;
  }
}

export function readRoadmaps(limit: number, cursor?: string | string[]) {
  return readPublic((db) => publicRoadmaps(db, { limit, after: pageCursor(cursor) }));
}

export function readCohorts(limit: number, cursor?: string | string[], openOnly = false) {
  return readPublic((db) => listPublicCohorts(db, {
    limit, after: pageCursor(cursor), registrationOpen: openOnly ? true : undefined,
  }));
}

export const readOpenCohorts = cache(() => readCohorts(2, undefined, true));

export const readRoadmap = cache((slug: string) => readPublic((db) => publicRoadmap(db, slug)));
export const readCohort = cache((slug: string) => readPublic((db) => getPublicCohort(db, slug)));

export const readProgrammeRoadmaps = cache(() => readPublic((db) => publicRoadmaps(db, {
  limit: 2, slugs: [springIntake.studio.roadmap, springIntake.dsa.roadmap],
})));

export const readSpringSchedule = cache(() => readPublic((db) => db.select({
  track: tracks.slug, week: roadmapWeeks.weekNumber, startsAt: clubSessions.startsAt, endsAt: clubSessions.endsAt,
  status: clubSessions.status,
}).from(cohorts)
  .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.cohortId, cohorts.id))
  .innerJoin(tracks, eq(tracks.id, cohortRoadmaps.trackId))
  .innerJoin(clubSessions, eq(clubSessions.cohortRoadmapId, cohortRoadmaps.id))
  .innerJoin(roadmapWeeks, eq(roadmapWeeks.id, clubSessions.weekId))
  .where(and(
    eq(cohorts.slug, springIntake.slug), isNotNull(cohorts.publishedAt), inArray(cohorts.lifecycle, ["UPCOMING", "ACTIVE", "COMPLETED"]),
    inArray(tracks.slug, [springIntake.studio.track, springIntake.dsa.track]), isNull(tracks.archivedAt),
    eq(clubSessions.visibility, "PUBLISHED"),
  )).orderBy(asc(clubSessions.startsAt))));

export type ProgrammeSlot = NonNullable<Awaited<ReturnType<typeof readSpringSchedule>>["data"]>[number];
