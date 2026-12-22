import "server-only";
import { notFound } from "next/navigation";
import { readPages, readResource } from "@/app/(member)/app/data";
import { ApiError } from "@/server/http/errors";
import { uploadConfiguration } from "@/server/integrations/storage/private-blob";
import { getMember } from "@/server/modules/members/service";
import { getReport, listReportRevisions } from "@/server/modules/reports/service";
import type { AdminAccount } from "../data";

export async function leaderReport(account: AdminAccount, id: string) {
  const report = await readResource(getReport(account.db, account.access, id));
  if (!("version" in report)) notFound();
  return report;
}

export function reportRevisions(account: AdminAccount, id: string) {
  return readResource(readPages((filter) => listReportRevisions(account.db, account.access, id, filter)));
}

export async function leaderName(account: AdminAccount, id: string) {
  try {
    const member = await getMember(account.db, account.access, id);
    return member.displayName;
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

export function imageUploadsEnabled() {
  try {
    uploadConfiguration();
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAVAILABLE") return false;
    throw error;
  }
}
