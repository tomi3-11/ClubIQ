import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { hasActiveMembership, portalHome, requireAccount } from "@/app/account/session";
import { pageCursor } from "@/app/(public)/data";
import { ApiError } from "@/server/http/errors";
import { ownEnrolments } from "@/server/modules/admissions/enrolments";
import type { PageFilter } from "@/server/modules/admissions/input";
import { listPinned } from "@/server/modules/curriculum/sessions";
import { ownProgress } from "@/server/modules/assignments/progress";

type Search = Record<string, string | string[] | undefined>;
export type MemberAccount = Awaited<ReturnType<typeof requireMemberPage>>;
export type Enrolment = Awaited<ReturnType<typeof ownEnrolments>>["data"][number];
export type TrackOption = { slug: string; name: string };

export async function requireMemberPage(path: string, search: Search = {}) {
  const account = await requireAccount(pageHref(path, search));
  if (!hasActiveMembership(account)) redirect(portalHome(account.me));
  return account;
}

export const memberEnrolments = cache((account: MemberAccount) => readPages((filter) =>
  ownEnrolments(account.db, account.me.user.id, { ...filter, eligibleOnly: true }),
));

export async function requireCohortPage(account: MemberAccount, cohortId: string) {
  const enrolment = (await memberEnrolments(account)).find((item) => item.cohort.id === cohortId.toLowerCase());
  if (!enrolment) notFound();
  await readResource(account.access.policy().requireCohortAccess(enrolment.cohort.id, "read"));
  return enrolment;
}

export async function readResource<T>(result: Promise<T>) {
  try {
    return await result;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  }
}

export function idParam(value: string) {
  if (!z.uuid().safeParse(value).success) notFound();
  return value.toLowerCase();
}

export function optionalId(value: Search[string]) {
  return typeof value === "string" && z.uuid().safeParse(value).success ? value.toLowerCase() : undefined;
}

export function pageHref(path: string, search: Search = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === "string" && value) query.set(key, value);
  }
  return query.size ? `${path}?${query.toString()}` : path;
}

export async function readPages<T>(read: (filter: PageFilter) => Promise<{ data: T[]; nextCursor: string | null }>) {
  let nextCursor: string | null = null;
  const rows: T[] = [];
  do {
    const page = await read({ limit: 100, after: pageCursor(nextCursor ?? undefined) });
    rows.push(...page.data);
    nextCursor = page.nextCursor;
  } while (nextCursor);
  return rows;
}

export async function pinnedRoadmaps(account: MemberAccount, cohortId: string) {
  return readResource(readPages((filter) => listPinned(account.db, account.access, cohortId, filter)));
}

export async function progressByAssignment(account: MemberAccount, cohortId: string, assignmentIds: string[]) {
  if (!assignmentIds.length) return new Map<string, never>();
  const rows = await readResource(readPages((filter) =>
    ownProgress(account.db, account.access, cohortId, { ...filter, assignmentIds })));
  return new Map(rows.map((item) => [item.assignmentId, item]));
}

export function trackFilter(value: Search[string], tracks: TrackOption[]) {
  return tracks.find((track) => track.slug === value)?.slug;
}

export function weekFilter(value: Search[string]) {
  if (typeof value !== "string" || !/^[1-9][0-9]?$/.test(value)) return undefined;
  const number = Number(value);
  return number <= 40 ? number : undefined;
}

export function dateFilter(value: Search[string], nextDay = false) {
  if (typeof value !== "string" || !z.iso.date().safeParse(value).success) return undefined;
  const date = new Date(`${value}T00:00:00+03:00`);
  if (nextDay) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}
