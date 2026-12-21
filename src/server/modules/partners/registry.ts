import "server-only";
import { and, desc, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { clubMemberships, contractDocuments, contracts, files, partners, users } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { searchPattern } from "@/server/http/input";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { databaseNow } from "@/server/modules/admissions/cohorts";
import { eligibleIdentity } from "@/server/modules/admissions/enrolments";
import type { PageFilter } from "@/server/modules/admissions/input";
import { auditPartnerAccess, lockContract, lockPartner, missingContract, missingPartner } from "./access";
import type { attachDocument, contractQuery, editContract, editPartner, newContract, newPartner, partnerQuery } from "./input";

type Partner = typeof partners.$inferSelect;
type Contract = typeof contracts.$inferSelect;
const today = sql`(statement_timestamp() at time zone 'Africa/Nairobi')::date`;
const expired = sql<boolean>`coalesce(${contracts.expiresOn} < ${today}, false)`;
const dueSoon = sql<boolean>`coalesce(${contracts.expiresOn} between ${today} and (${today} + 30), false)`;
const contractTimes = { isExpired: expired, expiryDueSoon: dueSoon };
const partnerArchived = () => new ApiError("CONFLICT", "This partner is archived.");
const contractArchived = () => new ApiError("CONFLICT", "This contract is archived.");

function partnerDto(row: Partner) {
  return {
    id: row.id, name: row.name, organisationType: row.organisationType, websiteUrl: row.websiteUrl,
    contactName: row.contactName, contactEmail: row.contactEmail, notes: row.notes, status: row.status, version: row.version,
    relationshipStartedAt: row.relationshipStartedAt?.toISOString() ?? null, archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

function contractSummary(row: Contract, flags: { isExpired: boolean; expiryDueSoon: boolean }) {
  return {
    id: row.id, partnerId: row.partnerId, title: row.title, status: row.status, effectiveOn: row.effectiveOn,
    expiresOn: row.expiresOn, archivedAt: row.archivedAt?.toISOString() ?? null, version: row.version, ...flags,
  };
}

function contractDto(row: Contract, flags: { isExpired: boolean; expiryDueSoon: boolean }) {
  return { ...contractSummary(row, flags), description: row.description, ownerUserId: row.ownerUserId, renewalNote: row.renewalNote };
}

export async function listPartners(db: Database, access: Access, filter: PageFilter & Omit<z.output<typeof partnerQuery>, "cursor">, requestId: string) {
  await auditPartnerAccess(db, access, "partner.list", "partner_registry", requestId, requestId);
  const term = filter.search ? searchPattern(filter.search) : undefined;
  const t = partners;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t }).from(t).where(and(
    filter.archived ? isNotNull(t.archivedAt) : isNull(t.archivedAt),
    filter.status ? eq(t.status, filter.status) : undefined,
    term ? or(ilike(t.name, term), ilike(t.organisationType, term), ilike(t.contactName, term), ilike(t.contactEmail, term)) : undefined,
    beforeCursor(t.createdAt, t.id, filter.after),
  )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row }) => partnerDto(row)), nextCursor };
}

export async function getPartner(db: Database, access: Access, id: string, requestId: string) {
  await auditPartnerAccess(db, access, "partner.read", "partner", id, requestId);
  const [row] = await db.select().from(partners).where(eq(partners.id, id));
  if (!row) throw missingPartner();
  const summaries = await db.select({ row: contracts, ...contractTimes }).from(contracts).where(eq(contracts.partnerId, id))
    .orderBy(desc(contracts.createdAt), desc(contracts.id)).limit(26);
  return {
    ...partnerDto(row), contracts: summaries.slice(0, 25).map(({ row, ...flags }) => contractSummary(row, flags)),
    additionalContracts: summaries.length > 25,
  };
}

async function duplicatePartner(tx: Transaction, name: string, except?: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:partner:${name.toLowerCase()}`}, 0))`);
  const [row] = await tx.select({ id: partners.id }).from(partners).where(and(
    sql`lower(${partners.name}) = lower(${name})`, isNull(partners.archivedAt),
    except ? sql`${partners.id} <> ${except}` : undefined,
  )).limit(1);
  return Boolean(row);
}

export async function createPartner(db: Database, access: Access, input: z.output<typeof newPartner>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const possibleDuplicate = await duplicatePartner(tx, input.name);
    const [row] = await tx.insert(partners).values({
      ...input, relationshipStartedAt: input.relationshipStartedAt === undefined && input.status === "ACTIVE" ? databaseNow : input.relationshipStartedAt,
    }).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "partner.create", resourceType: "partner", resourceId: row.id, requestId,
      safeMetadata: { status: row.status },
    });
    return { data: partnerDto(row), possibleDuplicate };
  });
}

export async function updatePartner(
  db: Database, access: Access, id: string, input: z.output<typeof editPartner>, requestId: string, archive = false,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const row = await lockPartner(tx, id);
    if (row.version !== input.version) throw staleRecord();
    if (row.archivedAt) throw partnerArchived();
    const changed = input.name && input.name.toLowerCase() !== row.name.toLowerCase();
    const possibleDuplicate = changed ? await duplicatePartner(tx, input.name!, id) : false;
    const start = input.relationshipStartedAt === undefined && input.status === "ACTIVE" && !row.relationshipStartedAt;
    const [saved] = await tx.update(partners).set({
      ...input, relationshipStartedAt: start ? databaseNow : input.relationshipStartedAt,
      archivedAt: archive ? databaseNow : undefined, updatedAt: databaseNow, version: row.version + 1,
    }).where(eq(partners.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: archive ? "partner.archive" : "partner.edit", resourceType: "partner", resourceId: id,
      requestId, safeMetadata: { oldStatus: row.status, newStatus: saved.status },
    });
    return { data: partnerDto(saved), possibleDuplicate };
  });
}

export async function listContracts(
  db: Database, access: Access, partnerId: string, filter: PageFilter & Omit<z.output<typeof contractQuery>, "cursor">, requestId: string,
) {
  await auditPartnerAccess(db, access, "contract.list", "partner", partnerId, requestId);
  const [partner] = await db.select({ id: partners.id }).from(partners).where(eq(partners.id, partnerId));
  if (!partner) throw missingPartner();
  const t = contracts;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t, ...contractTimes }).from(t).where(and(
    eq(t.partnerId, partnerId), filter.archived === undefined ? undefined : filter.archived ? isNotNull(t.archivedAt) : isNull(t.archivedAt),
    filter.status ? eq(t.status, filter.status) : undefined,
    filter.isExpired === undefined ? undefined : eq(expired, filter.isExpired),
    filter.expiryDueSoon === undefined ? undefined : eq(dueSoon, filter.expiryDueSoon),
    beforeCursor(t.createdAt, t.id, filter.after),
  )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, ...item }) => contractSummary(row, { isExpired: item.isExpired, expiryDueSoon: item.expiryDueSoon })), nextCursor };
}

async function contractDetails(db: Database | Transaction, id: string) {
  const [item] = await db.select({ row: contracts, ...contractTimes }).from(contracts).where(eq(contracts.id, id));
  if (!item) throw missingContract();
  const { row, ...flags } = item;
  return contractDto(row, flags);
}

export async function getContract(db: Database, access: Access, id: string, requestId: string) {
  await auditPartnerAccess(db, access, "contract.read", "contract", id, requestId);
  return contractDetails(db, id);
}

function dateOrder(effective: string | null | undefined, expires: string | null | undefined) {
  if (effective && expires && effective > expires) throw new ApiError("VALIDATION_ERROR", "The expiry date must be on or after the effective date.");
}

async function ownerActive(tx: Transaction, target: typeof users.$inferSelect | undefined) {
  const [membership] = target ? await tx.select().from(clubMemberships).where(eq(clubMemberships.userId, target.id)) : [];
  if (!eligibleIdentity(target) || membership?.role !== "LEADER" || membership.status !== "ACTIVE") {
    throw new ApiError("VALIDATION_ERROR", "Choose an active leader as contract owner.");
  }
}

export async function createContract(db: Database, access: Access, partnerId: string, input: z.output<typeof newContract>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader", false, input.ownerUserId ?? undefined);
    const partner = await lockPartner(tx, partnerId);
    if (partner.archivedAt) throw partnerArchived();
    if (input.ownerUserId) await ownerActive(tx, actor.target);
    dateOrder(input.effectiveOn, input.expiresOn);
    const [row] = await tx.insert(contracts).values({ ...input, partnerId }).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "contract.create", resourceType: "contract", resourceId: row.id,
      requestId, safeMetadata: { partnerId, status: row.status, ownerUserId: row.ownerUserId },
    });
    return contractDetails(tx, row.id);
  });
}

export async function updateContract(
  db: Database, access: Access, id: string, input: z.output<typeof editContract>, requestId: string, archive = false,
) {
  return db.transaction(async (tx) => {
    const sensitive = archive || input.ownerUserId !== undefined || input.status !== undefined;
    const actor = await access.authorizeWrite(tx, "leader", sensitive, input.ownerUserId ?? undefined);
    const row = await lockContract(tx, id);
    if (row.version !== input.version) throw staleRecord();
    if (row.archivedAt) throw contractArchived();
    if (input.ownerUserId) await ownerActive(tx, actor.target);
    dateOrder(input.effectiveOn === undefined ? row.effectiveOn : input.effectiveOn, input.expiresOn === undefined ? row.expiresOn : input.expiresOn);
    const [saved] = await tx.update(contracts).set({
      ...input, archivedAt: archive ? databaseNow : undefined, version: row.version + 1, updatedAt: databaseNow,
    }).where(eq(contracts.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: archive ? "contract.archive" : "contract.edit", resourceType: "contract", resourceId: id,
      requestId, safeMetadata: { oldStatus: row.status, newStatus: saved.status, oldOwnerId: row.ownerUserId, newOwnerId: saved.ownerUserId },
    });
    return contractDetails(tx, id);
  });
}

function fileVersion(row: typeof contractDocuments.$inferSelect, file: typeof files.$inferSelect) {
  return {
    id: row.id, fileId: file.id, revisionNumber: row.revisionNumber, originalName: file.safeOriginalName,
    mimeType: file.mimeType, sizeBytes: file.sizeBytes, uploadedByUserId: row.uploadedByUserId, createdAt: row.createdAt.toISOString(),
  };
}

export async function documentVersions(db: Database, access: Access, id: string, filter: PageFilter, requestId: string) {
  await auditPartnerAccess(db, access, "contract.documents.read", "contract", id, requestId);
  const [contract] = await db.select({ id: contracts.id }).from(contracts).where(eq(contracts.id, id));
  if (!contract) throw missingContract();
  const t = contractDocuments;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), row: t, file: files }).from(t)
    .innerJoin(files, eq(files.id, t.fileId)).where(and(eq(t.contractId, id), beforeCursor(t.createdAt, t.id, filter.after)))
    .orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, file }) => fileVersion(row, file)), nextCursor };
}

export async function appendDocument(
  db: Database, access: Access, id: string, input: z.output<typeof attachDocument>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const contract = await lockContract(tx, id);
    if (contract.version !== input.version) throw staleRecord();
    if (contract.archivedAt) throw contractArchived();
    const [file] = await tx.select().from(files).where(and(
      eq(files.id, input.fileId), eq(files.state, "READY"), eq(files.purpose, "CONTRACT_PDF"),
      eq(files.intendedResourceType, "contract"), eq(files.intendedResourceId, id), eq(files.uploaderUserId, actor.userId),
    )).for("no key update");
    if (!file) throw new ApiError("VALIDATION_ERROR", "Choose a scanned PDF you uploaded to this contract.");
    const [prior] = await tx.select({ version: contractDocuments.revisionNumber }).from(contractDocuments)
      .where(eq(contractDocuments.contractId, id)).orderBy(desc(contractDocuments.revisionNumber)).limit(1);
    const [added] = await tx.insert(contractDocuments).values({
      contractId: id, fileId: file.id, uploadedByUserId: actor.userId, revisionNumber: (prior?.version ?? 0) + 1,
    }).onConflictDoNothing({ target: contractDocuments.fileId }).returning();
    if (!added) throw new ApiError("CONFLICT", "This PDF is already attached.");
    await tx.update(contracts).set({ version: contract.version + 1, updatedAt: databaseNow }).where(eq(contracts.id, id));
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "contract.document.attach", resourceType: "contract", resourceId: id,
      requestId, safeMetadata: { fileId: file.id, revisionNumber: added.revisionNumber },
    });
    return { ...fileVersion(added, file), contractVersion: contract.version + 1 };
  });
}
