import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { consumeRateLimit } from "@/server/db/rate-limit";
import { contractDocuments, files, reportRevisionFiles, submissionFiles } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { enqueueJob } from "@/server/jobs/outbox";
import { assignmentScope, lockOwnDraft, requireAssignedAccess, submissionById } from "@/server/modules/assignments/access";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import { auditPartnerAccess, lockContract } from "@/server/modules/partners/access";
import { lockReport, reportAccess, reportById, reportDraft } from "@/server/modules/reports/access";
import { storedFilename, type allocateInput } from "./input";

export const fileScanJob = "files.scan";
export const fileCleanupJob = "files.cleanup";
export type FileRecord = typeof files.$inferSelect;
const missingFile = () => new ApiError("NOT_FOUND", "The file was not found.");

function dto(row: FileRecord) {
  return { id: row.id, purpose: row.purpose, originalName: row.safeOriginalName, mimeType: row.mimeType, sizeBytes: row.sizeBytes,
    state: row.state, expiresAt: row.expiresAt?.toISOString() ?? null, version: row.version };
}

function authorizePurpose(purpose: FileRecord["purpose"], type: FileRecord["intendedResourceType"]) {
  if ((purpose === "REPORT_IMAGE" && type === "report") || (purpose === "STUDENT_REPORT" && type === "submission")
      || (purpose === "CONTRACT_PDF" && type === "contract")) return;
  throw new ApiError("FORBIDDEN", "This file purpose is unavailable.");
}

async function uploadScope(tx: Transaction, actor: { userId: string }, type: FileRecord["intendedResourceType"], id: string) {
  if (type === "submission") {
    const { scope, revision } = await lockOwnDraft(tx, actor.userId, id);
    if (revision.kind === "CODE") throw new ApiError("VALIDATION_ERROR", "This assignment does not accept PDFs.");
    return scope.cohortId;
  }
  if (type === "contract") {
    const contract = await lockContract(tx, id);
    if (contract.archivedAt) throw new ApiError("CONFLICT", "This contract is archived.");
    return null;
  }
  const report = await lockReport(tx, id);
  if (report.archivedAt || !await reportDraft(tx, id)) throw new ApiError("CONFLICT", "Open a report draft before uploading an image.");
  return report.cohortId;
}

async function quota(tx: Transaction, userId: string, cohortId: string | null, size: number) {
  const allocated = sql<number>`coalesce(sum(${files.sizeBytes}), 0)::int`;
  const [personal] = await tx.select({ total: allocated }).from(files).where(and(eq(files.uploaderUserId, userId), ne(files.state, "DELETED")));
  if (personal.total + size > 100 * 1024 ** 2) throw new ApiError("CONFLICT", "The uploader storage quota is full.");
  if (cohortId) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:storage:${cohortId}`}, 0))`);
    const [cohort] = await tx.select({ total: allocated }).from(files).where(and(eq(files.cohortId, cohortId), ne(files.state, "DELETED")));
    if (cohort.total + size > 500 * 1024 ** 2) throw new ApiError("CONFLICT", "The cohort storage quota is full.");
  }
}

export async function allocateFile(db: Database, access: Access, input: z.output<typeof allocateInput>, requestId: string) {
  authorizePurpose(input.purpose, input.intendedResourceType);
  const filename = storedFilename(input.originalName, input.mimeType);
  const image = input.purpose === "REPORT_IMAGE";
  if (!filename || (image ? input.mimeType === "application/pdf" || input.sizeBytes > 5 * 1024 ** 2 : input.mimeType !== "application/pdf")) {
    throw new ApiError("VALIDATION_ERROR", image
      ? "Report images must be JPEG or PNG with a matching extension and at most 5 MiB."
      : "PDF files must have a matching extension and be at most 10 MiB.");
  }
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, input.purpose === "STUDENT_REPORT" ? "member" : "leader");
    const cohortId = await uploadScope(tx, actor, input.intendedResourceType, input.intendedResourceId);
    await quota(tx, actor.userId, cohortId, input.sizeBytes);
    await consumeRateLimit(tx, { bucketKey: `upload:${actor.userId}`, limit: 30, windowSeconds: 3600 });
    const id = randomUUID();
    const [file] = await tx.insert(files).values({
      id, uploaderUserId: actor.userId, cohortId, purpose: input.purpose, mimeType: input.mimeType,
      sizeBytes: input.sizeBytes, intendedResourceType: input.intendedResourceType, intendedResourceId: input.intendedResourceId,
      storageKey: `clubiq/files/${id}.${filename.split(".").at(-1)}`, safeOriginalName: filename,
      expiresAt: sql`statement_timestamp() + interval '15 minutes'`,
    }).returning();
    await enqueueJob(tx, {
      kind: fileCleanupJob, dedupeKey: `file-expiry-${id}`, payload: { id },
      availableAt: new Date(file.expiresAt!.getTime() + 24 * 3600_000),
    });
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "file.allocate", resourceType: "file", resourceId: id, requestId });
    return { ...dto(file), upload: { pathname: file.storageKey, clientPayload: file.id, handleUploadUrl: "/api/v1/files/upload" } };
  });
}

export async function issueUpload(db: Database, access: Access, id: string, key: string) {
  return db.transaction(async (tx) => {
    const [observed] = await tx.select().from(files).where(eq(files.id, id));
    if (!observed) throw missingFile();
    authorizePurpose(observed.purpose, observed.intendedResourceType);
    const actor = await access.authorizeWrite(tx, observed.purpose === "STUDENT_REPORT" ? "member" : "leader");
    if (observed.uploaderUserId !== actor.userId || observed.storageKey !== key) throw missingFile();
    await uploadScope(tx, actor, observed.intendedResourceType, observed.intendedResourceId);
    const [issued] = await tx.update(files).set({ tokenIssuedAt: databaseNow, updatedAt: databaseNow }).where(and(
      eq(files.id, id), eq(files.state, "ALLOCATED"), gt(files.expiresAt, sql`clock_timestamp()`),
      sql`${files.tokenIssuedAt} is null`,
    )).returning();
    if (!issued) throw new ApiError("CONFLICT", "This upload grant expired or has already been issued.");
    return issued;
  });
}

export async function completeUpload(db: Database, id: string, blob: { pathname: string; contentType: string }) {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(files).where(eq(files.id, id)).for("no key update");
    if (!row || row.state !== "ALLOCATED" || !row.tokenIssuedAt || row.storageKey !== blob.pathname) return;
    const [updated] = await tx.update(files).set({
      state: blob.contentType === row.mimeType ? "QUARANTINED" : "REJECTED",
      updatedAt: databaseNow, version: row.version + 1,
    }).where(and(eq(files.id, id), isNotNull(files.tokenIssuedAt), gt(files.expiresAt, sql`clock_timestamp()`))).returning();
    if (updated?.state === "QUARANTINED") {
      await enqueueJob(tx, { kind: fileScanJob, dedupeKey: `file-scan-${id}`, payload: { id } });
    }
  });
}

export async function visibleFile(
  db: Database, access: Access, id: string, requestId: string = randomUUID(), download = false,
) {
  const [file] = await db.select().from(files).where(eq(files.id, id));
  if (!file || file.state === "DELETED") throw missingFile();
  authorizePurpose(file.purpose, file.intendedResourceType);
  if (file.intendedResourceType === "contract") {
    try {
      const actor = await access.policy().requireLeader();
      if (actor.userId !== file.uploaderUserId) {
        const [link] = await db.select({ id: contractDocuments.id }).from(contractDocuments).where(and(
          eq(contractDocuments.fileId, id), eq(contractDocuments.contractId, file.intendedResourceId),
        ));
        if (!link || file.state !== "READY") throw missingFile();
      }
      await auditPartnerAccess(db, access, download ? "contract.file_download" : "contract.file_read",
        "file", id, requestId, file.intendedResourceId);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw missingFile();
      throw error;
    }
    return file;
  }
  if (file.intendedResourceType === "submission") {
    const submission = await submissionById(db, file.intendedResourceId);
    const scope = await assignmentScope(db, submission.assignmentId);
    await requireAssignedAccess(access, scope, submission.userId);
    const member = await access.policy().requireMember();
    if (member.userId !== file.uploaderUserId) {
      const [linked] = await db.select({ id: submissionFiles.fileId }).from(submissionFiles)
        .where(and(eq(submissionFiles.fileId, id), eq(submissionFiles.submissionId, submission.id)));
      if (!linked || file.state !== "READY") throw missingFile();
    }
    return file;
  }
  const report = await reportById(db, file.intendedResourceId);
  await reportAccess(access, report);
  const member = await access.policy().requireMember();
  if (member.role !== "LEADER") {
    if (!report.currentPublishedRevisionId || file.state !== "READY") throw missingFile();
    const [linked] = await db.select({ id: reportRevisionFiles.fileId }).from(reportRevisionFiles).where(and(
      eq(reportRevisionFiles.fileId, file.id), eq(reportRevisionFiles.revisionId, report.currentPublishedRevisionId),
    ));
    if (!linked) throw missingFile();
  } else if (member.userId !== file.uploaderUserId && file.state !== "READY") {
    throw missingFile();
  }
  return file;
}

export async function getFile(db: Database, access: Access, id: string, requestId?: string) {
  return dto(await visibleFile(db, access, id, requestId));
}

export async function ownDraftFiles(db: Database, access: Access, submissionId: string) {
  const actor = await access.policy().requireMember();
  const draft = await submissionById(db, submissionId, actor.userId);
  await requireAssignedAccess(access, await assignmentScope(db, draft.assignmentId), actor.userId);
  if (draft.status !== "DRAFT") return [];
  const rows = await db.select().from(files).where(and(
    eq(files.uploaderUserId, actor.userId), eq(files.intendedResourceType, "submission"),
    eq(files.intendedResourceId, draft.id), eq(files.purpose, "STUDENT_REPORT"), ne(files.state, "DELETED"),
  )).orderBy(files.createdAt);
  return rows.map(dto);
}

export async function reportDraftImages(db: Database, access: Access, reportId: string) {
  const actor = await access.policy().requireLeader();
  const rows = await db.select().from(files).where(and(
    eq(files.intendedResourceType, "report"), eq(files.intendedResourceId, reportId),
    eq(files.purpose, "REPORT_IMAGE"), ne(files.state, "DELETED"),
    or(eq(files.state, "READY"), eq(files.uploaderUserId, actor.userId)),
  )).orderBy(files.createdAt);
  return rows.map(dto);
}

export async function ownContractDraftPdfs(db: Database, access: Access, contractId: string) {
  const actor = await access.policy().requireLeader();
  const rows = await db.select({ file: files }).from(files)
    .leftJoin(contractDocuments, eq(contractDocuments.fileId, files.id))
    .where(and(eq(files.uploaderUserId, actor.userId), eq(files.intendedResourceType, "contract"),
      eq(files.intendedResourceId, contractId), eq(files.purpose, "CONTRACT_PDF"), ne(files.state, "DELETED"), isNull(contractDocuments.id)))
    .orderBy(desc(files.createdAt)).limit(30);
  return rows.map(({ file }) => dto(file));
}

export async function deleteFile(db: Database, access: Access, id: string, requestId: string) {
  return db.transaction(async (tx) => {
    const [observed] = await tx.select().from(files).where(eq(files.id, id));
    if (!observed) throw missingFile();
    authorizePurpose(observed.purpose, observed.intendedResourceType);
    const actor = await access.authorizeWrite(tx, observed.purpose === "STUDENT_REPORT" ? "member" : "leader", observed.purpose === "CONTRACT_PDF");
    if (observed.intendedResourceType === "submission") await lockOwnDraft(tx, actor.userId, observed.intendedResourceId);
    else if (observed.intendedResourceType === "contract") await lockContract(tx, observed.intendedResourceId);
    else await lockReport(tx, observed.intendedResourceId);
    const [row] = await tx.select().from(files).where(eq(files.id, id)).for("no key update");
    if (row.state === "DELETED") return;
    const [reference] = await tx.select({ id: reportRevisionFiles.revisionId }).from(reportRevisionFiles)
      .where(eq(reportRevisionFiles.fileId, id)).limit(1);
    const [submissionReference] = await tx.select({ id: submissionFiles.submissionId }).from(submissionFiles)
      .where(eq(submissionFiles.fileId, id));
    const [contractReference] = await tx.select({ id: contractDocuments.id }).from(contractDocuments)
      .where(eq(contractDocuments.fileId, id));
    if (reference || submissionReference || contractReference) {
      throw new ApiError("CONFLICT", "Detach this file from its draft before deleting it. Historical files are retained.");
    }
    await tx.update(files).set({ state: "DELETED", version: row.version + 1, updatedAt: databaseNow }).where(eq(files.id, id));
    await enqueueJob(tx, {
      kind: fileCleanupJob, dedupeKey: `file-delete-${id}`, payload: { id }, availableAt: row.expiresAt ?? undefined,
    });
    await recordAuditEvent(tx, { actorUserId: actor.userId, action: "file.delete", resourceType: "file", resourceId: id, requestId });
  });
}
