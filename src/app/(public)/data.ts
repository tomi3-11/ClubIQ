import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { decodeCursor } from "@/server/http/cursor";
import { ApiError } from "@/server/http/errors";
import { timeCursor } from "@/server/http/pagination";
import { getPublicCohort, listPublicCohorts } from "@/server/modules/admissions/cohorts";
import { publicRoadmap, publicRoadmaps } from "@/server/modules/curriculum/roadmaps";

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

export const readRoadmap = cache((slug: string) => readPublic((db) => publicRoadmap(db, slug)));
export const readCohort = cache((slug: string) => readPublic((db) => getPublicCohort(db, slug)));
