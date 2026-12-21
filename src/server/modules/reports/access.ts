import "server-only";
import { and, eq } from "drizzle-orm";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { reportRevisions, reports } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";

type Report = typeof reports.$inferSelect;
export const missingReport = () => new ApiError("NOT_FOUND", "The report was not found.");
export const missingRevision = () => new ApiError("NOT_FOUND", "The report revision was not found.");

export async function reportById(db: Database | Transaction, id: string) {
  const [report] = await db.select().from(reports).where(eq(reports.id, id));
  if (!report) throw missingReport();
  return report;
}

export async function lockReport(tx: Transaction, id: string) {
  const [report] = await tx.select().from(reports).where(eq(reports.id, id)).for("no key update");
  if (!report) throw missingReport();
  return report;
}

export async function reportDraft(db: Database | Transaction, id: string) {
  const [draft] = await db.select().from(reportRevisions)
    .where(and(eq(reportRevisions.reportId, id), eq(reportRevisions.state, "DRAFT")));
  return draft;
}

export function reportAccess(access: Access, report: Report) {
  const published = !report.archivedAt && report.currentPublishedRevisionId;
  const visibility = report.visibility === "COHORT" && report.cohortId ? "cohort" : report.visibility === "CLUB" ? "member" : "leader";
  return access.policy({
    async resource() {
      return { visibility: published ? visibility : "leader", cohortId: report.cohortId ?? undefined };
    },
  }).requireResourceAccess("report", report.id, "read");
}
