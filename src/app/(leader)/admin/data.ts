import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { readPages, readResource } from "@/app/(member)/app/data";
import { requireAccount } from "@/app/(public)/account/session";
import { decodeCursor } from "@/server/http/cursor";
import { ApiError } from "@/server/http/errors";
import { getCohort, listCohorts, listSemesters } from "@/server/modules/admissions/cohorts";

export type AdminAccount = Awaited<ReturnType<typeof requireLeaderPage>>;
export type Query = Record<string, string | string[] | undefined>;

export async function requireLeaderPage(path: string) {
  const account = await requireAccount(path);
  if (account.me.membership?.status !== "ACTIVE" || account.me.membership.role !== "LEADER") notFound();
  await readResource(account.access.policy().requireLeader());
  return account;
}

export function stringParam(value: Query[string], max = 120) {
  return typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : undefined;
}

export function choice<T extends string>(value: Query[string], choices: readonly T[]): T | undefined {
  return choices.find((item) => item === value);
}

export function memberCursor(value?: string) {
  if (!value) return undefined;
  try {
    return decodeCursor(value, z.uuid());
  } catch (error) {
    if (error instanceof ApiError && error.code === "VALIDATION_ERROR") return undefined;
    throw error;
  }
}

export const cohortsFor = cache((account: AdminAccount) =>
  readPages((filter) => listCohorts(account.db, account.access, filter)),
);

export const semestersFor = cache((account: AdminAccount) =>
  readPages((filter) => listSemesters(account.db, account.access, filter)),
);

export function cohortFor(account: AdminAccount, id: string) {
  return readResource(getCohort(account.db, account.access, id));
}
