import "server-only";
import { and, asc, desc, eq, exists, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { clubSessions, cohortEnrolments, cohortRoadmaps, cohorts, files, reportRevisionFiles, reportRevisions, reports, semesters } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import type { PageFilter } from "@/server/modules/admissions/input";
import type { RichDocument } from "@/shared/contracts/rich-text";
import { lockReport, missingReport, missingRevision, reportAccess, reportById, reportDraft } from "./access";
import type { editReport, editReportRevision, newReport, reportQuery } from "./input";
import { documentFiles } from "./rich-text";

type Report = typeof reports.$inferSelect;
type Revision = typeof reportRevisions.$inferSelect;
const reportArchived = () => new ApiError("CONFLICT", "This report is archived.");

function reportDto(report: Report) {
  return {
    id: report.id, kind: report.kind, visibility: report.visibility, sessionId: report.sessionId, cohortId: report.cohortId,
    semesterId: report.semesterId, currentPublishedRevisionId: report.currentPublishedRevisionId,
    archivedAt: report.archivedAt?.toISOString() ?? null, version: report.version,
  };
}

function revisionSummary(revision: Pick<Revision, "id" | "revisionNumber" | "title" | "summary" | "publishedAt">) {
  return {
    revisionId: revision.id, revisionNumber: revision.revisionNumber, title: revision.title, summary: revision.summary,
    publishedAt: revision.publishedAt?.toISOString() ?? null,
  };
}

function memberReport(report: Report) {
  return {
    id: report.id, kind: report.kind, visibility: report.visibility, sessionId: report.sessionId,
    cohortId: report.cohortId, semesterId: report.semesterId,
  };
}

type ReportFilter = Omit<z.output<typeof reportQuery>, "limit" | "cursor">;
export function reportFilters(filter: ReportFilter) {
  return and(
    filter.cohortId ? eq(reports.cohortId, filter.cohortId) : undefined,
    filter.semesterId ? eq(reports.semesterId, filter.semesterId) : undefined,
    filter.sessionId ? eq(reports.sessionId, filter.sessionId) : undefined,
    filter.from ? gte(sql`coalesce(${clubSessions.startsAt}, ${reports.createdAt})`, filter.from) : undefined,
    filter.to ? lt(sql`coalesce(${clubSessions.startsAt}, ${reports.createdAt})`, filter.to) : undefined,
  );
}

const draft = alias(reportRevisions, "draft_summary");
const selectSummary = (t: typeof reportRevisions | typeof draft) => ({
  id: t.id, revisionNumber: t.revisionNumber, title: t.title, summary: t.summary, publishedAt: t.publishedAt,
});

export async function listReports(db: Database, access: Access, filter: ReportFilter & PageFilter & { publishedOnly?: boolean }) {
  const member = await access.policy().requireMember();
  const admin = member.role === "LEADER" && !filter.publishedOnly;
  const enrolled = exists(db.select({ id: cohortEnrolments.id }).from(cohortEnrolments).where(and(
    eq(cohortEnrolments.cohortId, reports.cohortId), eq(cohortEnrolments.userId, member.userId),
    inArray(cohortEnrolments.status, ["ACTIVE", "COMPLETED"]),
  )));
  const rows = await db.select({
    id: reports.id, cursorTime: cursorTime(reports.createdAt), report: reports,
    published: selectSummary(reportRevisions), draft: selectSummary(draft), sessionTitle: clubSessions.title,
  }).from(reports).leftJoin(clubSessions, eq(clubSessions.id, reports.sessionId))
    .leftJoin(reportRevisions, and(eq(reportRevisions.id, reports.currentPublishedRevisionId),
      eq(reportRevisions.reportId, reports.id), eq(reportRevisions.state, "PUBLISHED")))
    .leftJoin(draft, and(sql`${admin}`, eq(draft.reportId, reports.id), eq(draft.state, "DRAFT")))
    .where(and(
      reportFilters(filter), beforeCursor(reports.createdAt, reports.id, filter.after),
      admin ? undefined : and(isNull(reports.archivedAt), isNotNull(reportRevisions.id),
        or(eq(reports.visibility, "CLUB"), and(eq(reports.visibility, "COHORT"), enrolled))),
    )).orderBy(desc(reports.createdAt), desc(reports.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return {
    data: page.map((item) => {
      const revision = item.published?.id ? item.published : item.draft;
      const dto = revision?.id && revision.revisionNumber !== null && revision.title !== null && revision.summary !== null
        ? revisionSummary({ id: revision.id, revisionNumber: revision.revisionNumber, title: revision.title,
          summary: revision.summary, publishedAt: revision.publishedAt }) : null;
      return admin ? { ...reportDto(item.report), revision: dto, draftRevisionId: item.draft?.id ?? null, sessionTitle: item.sessionTitle }
        : { ...memberReport(item.report), revision: dto };
    }),
    nextCursor,
  };
}

async function filesForRevision(db: Database | Transaction, id: string) {
  return db.select({
    id: files.id, alt: reportRevisionFiles.altText, name: files.safeOriginalName,
    mimeType: files.mimeType, sizeBytes: files.sizeBytes, position: reportRevisionFiles.position,
  }).from(reportRevisionFiles).innerJoin(files, eq(files.id, reportRevisionFiles.fileId))
    .where(and(eq(reportRevisionFiles.revisionId, id), eq(files.state, "READY"))).orderBy(asc(reportRevisionFiles.position));
}

async function revisionDto(db: Database | Transaction, revision: Revision, admin: boolean) {
  const attachments = await filesForRevision(db, revision.id);
  return {
    ...revisionSummary(revision), contentJson: revision.contentJson, files: attachments,
    ...(admin ? { state: revision.state, version: revision.version, authoredByUserId: revision.authoredByUserId } : {}),
  };
}

export async function getReport(db: Database, access: Access, id: string) {
  const report = await reportById(db, id);
  await reportAccess(access, report);
  const actor = await access.policy().requireMember();
  const [published] = report.currentPublishedRevisionId ? await db.select().from(reportRevisions).where(and(
    eq(reportRevisions.id, report.currentPublishedRevisionId), eq(reportRevisions.reportId, id), eq(reportRevisions.state, "PUBLISHED"),
  )) : [];
  const admin = actor.role === "LEADER";
  if (!admin && !published) throw missingReport();
  const revision = published ? await revisionDto(db, published, admin) : null;
  return admin ? {
    ...reportDto(report), authorUserId: report.authorUserId, draftRevisionId: (await reportDraft(db, id))?.id ?? null, revision,
  } : { ...memberReport(report), revision };
}

async function reportScope(tx: Transaction, input: z.output<typeof newReport>) {
  if (input.kind === "SESSION") {
    if (!input.sessionId || input.cohortId || input.semesterId) {
      throw new ApiError("VALIDATION_ERROR", "Session reports derive cohort and semester from the selected session.");
    }
    const [item] = await tx.select({ session: clubSessions, cohort: cohorts }).from(clubSessions)
      .innerJoin(cohortRoadmaps, eq(cohortRoadmaps.id, clubSessions.cohortRoadmapId))
      .innerJoin(cohorts, eq(cohorts.id, cohortRoadmaps.cohortId)).where(eq(clubSessions.id, input.sessionId))
      .for("share", { of: clubSessions });
    if (!item) throw new ApiError("NOT_FOUND", "The session was not found.");
    if (item.session.status === "CANCELLED") throw new ApiError("CONFLICT", "A cancelled session cannot receive a new report.");
    return { sessionId: input.sessionId, cohortId: item.cohort.id, semesterId: item.cohort.semesterId };
  }
  if (input.sessionId) throw new ApiError("VALIDATION_ERROR", "A general report cannot reference a session.");
  if (input.cohortId) {
    const [cohort] = await tx.select().from(cohorts).where(eq(cohorts.id, input.cohortId));
    if (!cohort) throw new ApiError("NOT_FOUND", "The cohort was not found.");
    if (input.semesterId && cohort.semesterId !== input.semesterId) throw new ApiError("VALIDATION_ERROR", "The cohort and semester must match.");
    return { cohortId: cohort.id, semesterId: cohort.semesterId };
  }
  if (input.semesterId) {
    const [semester] = await tx.select({ id: semesters.id }).from(semesters).where(eq(semesters.id, input.semesterId));
    if (!semester) throw new ApiError("NOT_FOUND", "The semester was not found.");
  }
  if (input.visibility === "COHORT") throw new ApiError("VALIDATION_ERROR", "Cohort visibility requires a cohort.");
  return { semesterId: input.semesterId };
}

export async function createReport(db: Database, access: Access, input: z.output<typeof newReport>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    if (documentFiles(input.contentJson).size) throw new ApiError("VALIDATION_ERROR", "Create the draft before attaching images.");
    const scope = await reportScope(tx, input);
    const [report] = await tx.insert(reports).values({
      ...scope, kind: input.kind, visibility: input.visibility, authorUserId: actor.userId,
    }).onConflictDoNothing({ target: reports.sessionId }).returning();
    if (!report) throw new ApiError("CONFLICT", "A report already exists for this session.");
    const [draft] = await tx.insert(reportRevisions).values({
      reportId: report.id, revisionNumber: 1, title: input.title, summary: input.summary,
      contentJson: input.contentJson, authoredByUserId: actor.userId,
    }).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "report.create", resourceType: "report", resourceId: report.id,
      requestId, safeMetadata: { visibility: report.visibility },
    });
    return { ...reportDto(report), draft: await revisionDto(tx, draft, true) };
  });
}

export async function changeReport(
  db: Database, access: Access, id: string, input: z.output<typeof editReport> | { version: number; operation: "unpublish" | "archive" },
  requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const report = await lockReport(tx, id);
    if (report.version !== input.version) throw staleRecord();
    if (report.archivedAt) throw reportArchived();
    const operation = "operation" in input ? input.operation : "visibility";
    const visibility = "visibility" in input ? input.visibility : report.visibility;
    if (visibility === "COHORT" && !report.cohortId) throw new ApiError("VALIDATION_ERROR", "Cohort visibility requires a cohort.");
    const [saved] = await tx.update(reports).set({
      visibility, archivedAt: operation === "archive" ? databaseNow : undefined,
      currentPublishedRevisionId: operation === "unpublish" ? null : undefined,
      version: report.version + 1, updatedAt: databaseNow,
    }).where(eq(reports.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: `report.${operation}`, resourceType: "report", resourceId: id,
      requestId, safeMetadata: { oldVisibility: report.visibility, newVisibility: visibility, revisionId: report.currentPublishedRevisionId },
    });
    return reportDto(saved);
  });
}

export async function listReportRevisions(db: Database, access: Access, id: string, filter: PageFilter) {
  await access.policy().requireLeader();
  await reportById(db, id);
  const t = reportRevisions;
  const rows = await db.select({ ...selectSummary(t), cursorTime: cursorTime(t.createdAt), state: t.state, version: t.version })
    .from(t).where(and(eq(t.reportId, id), beforeCursor(t.createdAt, t.id, filter.after)))
    .orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map((row) => ({ ...revisionSummary(row), state: row.state, version: row.version })), nextCursor };
}

async function revisionById(db: Database | Transaction, id: string) {
  const [row] = await db.select().from(reportRevisions).where(eq(reportRevisions.id, id));
  if (!row) throw missingRevision();
  return row;
}

export async function getReportRevision(db: Database, access: Access, id: string) {
  await access.policy().requireLeader();
  const revision = await revisionById(db, id);
  return { reportId: revision.reportId, ...await revisionDto(db, revision, true) };
}

async function lockDraft(tx: Transaction, id: string, version: number) {
  const observed = await revisionById(tx, id);
  const report = await lockReport(tx, observed.reportId);
  if (report.archivedAt) throw reportArchived();
  const [revision] = await tx.select().from(reportRevisions).where(eq(reportRevisions.id, id)).for("no key update");
  if (revision.version !== version) throw staleRecord();
  if (revision.state !== "DRAFT") throw new ApiError("CONFLICT", "Only draft revisions can be changed.");
  return { revision, report };
}

async function lockAttachments(tx: Transaction, reportId: string, ids: string[]) {
  if (!ids.length) return;
  const valid = await tx.select({ id: files.id }).from(files).where(and(
    inArray(files.id, ids), eq(files.state, "READY"), eq(files.purpose, "REPORT_IMAGE"),
    eq(files.intendedResourceType, "report"), eq(files.intendedResourceId, reportId),
  )).orderBy(asc(files.id)).for("no key update");
  if (valid.length !== ids.length) throw new ApiError("VALIDATION_ERROR", "Each image must be ready and allocated to this report.");
}

async function syncAttachments(tx: Transaction, revision: Revision, document: RichDocument, selected: string[] | undefined) {
  const embedded = documentFiles(document);
  const ids = selected ?? [...embedded.keys()];
  if (ids.length > 30 || new Set(ids).size !== ids.length || [...embedded.keys()].some((id) => !ids.includes(id))) {
    throw new ApiError("VALIDATION_ERROR", "Attach each referenced image once, up to 30 images.");
  }
  await lockAttachments(tx, revision.reportId, ids);
  await tx.delete(reportRevisionFiles).where(eq(reportRevisionFiles.revisionId, revision.id));
  if (ids.length) await tx.insert(reportRevisionFiles).values(ids.map((fileId, index) => ({
    fileId, revisionId: revision.id, altText: embedded.get(fileId) ?? null, position: index + 1,
  })));
}

export async function updateReportRevision(db: Database, access: Access, id: string, input: z.output<typeof editReportRevision>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision } = await lockDraft(tx, id, input.version);
    await syncAttachments(tx, revision, input.contentJson, input.fileIds);
    const [updated] = await tx.update(reportRevisions).set({
      title: input.title, summary: input.summary, contentJson: input.contentJson, version: revision.version + 1, updatedAt: databaseNow,
    }).where(eq(reportRevisions.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "report_revision.edit", resourceType: "report_revision", resourceId: id, requestId,
    });
    return revisionDto(tx, updated, true);
  });
}

export async function createReportDraft(db: Database, access: Access, id: string, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const report = await lockReport(tx, id);
    if (report.archivedAt) throw reportArchived();
    const [latest] = await tx.select().from(reportRevisions).where(eq(reportRevisions.reportId, id))
      .orderBy(desc(reportRevisions.revisionNumber)).limit(1);
    if (!latest || latest.state === "DRAFT") throw new ApiError("CONFLICT", "This report already has a draft.");
    const source = report.currentPublishedRevisionId ? await revisionById(tx, report.currentPublishedRevisionId) : latest;
    const [created] = await tx.insert(reportRevisions).values({
      reportId: id, revisionNumber: latest.revisionNumber + 1, title: source.title, summary: source.summary,
      contentJson: source.contentJson, authoredByUserId: actor.userId,
    }).returning();
    const attachments = await filesForRevision(tx, source.id);
    await syncAttachments(tx, created, source.contentJson, attachments.map(({ id }) => id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "report_revision.draft", resourceType: "report_revision", resourceId: created.id,
      requestId, safeMetadata: { sourceRevisionId: source.id },
    });
    return revisionDto(tx, created, true);
  });
}

export async function publishReport(db: Database, access: Access, id: string, version: number, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const { revision, report } = await lockDraft(tx, id, version);
    if (!revision.contentJson.content.length) throw new ApiError("VALIDATION_ERROR", "Add report content before publishing.");
    const attachments = await tx.select({ id: reportRevisionFiles.fileId }).from(reportRevisionFiles).where(eq(reportRevisionFiles.revisionId, id));
    await lockAttachments(tx, report.id, attachments.map(({ id }) => id));
    const [saved] = await tx.update(reportRevisions).set({
      state: "PUBLISHED", publishedAt: databaseNow, updatedAt: databaseNow, version: revision.version + 1,
    }).where(eq(reportRevisions.id, id)).returning();
    await tx.update(reports).set({
      currentPublishedRevisionId: id, updatedAt: databaseNow, version: report.version + 1,
    }).where(eq(reports.id, report.id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "report_revision.publish", resourceType: "report_revision",
      resourceId: id, requestId, safeMetadata: { reportId: report.id, visibility: report.visibility },
    });
    return revisionDto(tx, saved, true);
  });
}
