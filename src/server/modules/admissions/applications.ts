import "server-only";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { withIdempotency } from "@/server/db/idempotency";
import { applications, cohorts } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { searchPattern } from "@/server/http/input";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { enqueueEmail } from "@/server/integrations/email/queued";
import { assertOpenRegistration, cohortSummary, databaseNow, lockCohort, missingCohort } from "./cohorts";
import { decisionEmailKey, decisionJobKind } from "./decision-mail";
import { activeMembership, eligibleIdentity, enrol } from "./enrolments";
import type { applicationDecision, applicationQuery, editApplication, newApplication, PageFilter, reopenApplication, reviewQuery } from "./input";

type Application = typeof applications.$inferSelect;
type Scope = { userId: string } | { cohortId: string };
const missingApplication = () => new ApiError("NOT_FOUND", "The application was not found.");

function summary(row: Application, cohort: typeof cohorts.$inferSelect) {
  return {
    id: row.id, cohort: cohortSummary(cohort), status: row.status, publicDecisionMessage: row.publicDecisionMessage,
    submittedAt: row.submittedAt.toISOString(), reviewedAt: row.reviewedAt?.toISOString() ?? null, version: row.version,
  };
}

function details(row: Application, cohort: typeof cohorts.$inferSelect, leader: boolean) {
  const dto = {
    ...summary(row, cohort), fullName: row.fullName, programmeOfStudy: row.programmeOfStudy, yearOfStudy: row.yearOfStudy,
    motivation: row.motivation, personalEmailConfirmed: row.personalEmailConfirmed,
    privacyNoticeVersion: row.privacyNoticeVersion, consentAt: row.consentAt.toISOString(),
  };
  return leader ? { ...dto, userId: row.userId, email: row.emailSnapshot, reviewedByUserId: row.reviewedByUserId,
    reviewerNote: row.reviewerNote, reopenReason: row.reopenReason } : dto;
}

export function requireNotice(input?: string) {
  const expected = privacyNoticeVersion();
  if (!expected) throw new ApiError("UNAVAILABLE", "The privacy notice is temporarily unavailable.");
  if (input !== expected) throw new ApiError("VALIDATION_ERROR", "Accept the current privacy notice before submitting.");
}

export function privacyNoticeVersion() {
  const version = process.env.PRIVACY_NOTICE_VERSION?.trim();
  return version && version.length <= 80 ? version : undefined;
}

export async function browseApplications(
  db: Database | Transaction, scope: Scope,
  filter: PageFilter & Omit<z.output<typeof applicationQuery>, "cursor"> & { search?: string; cohortId?: string },
) {
  const leader = "cohortId" in scope;
  if (leader) {
    const [cohort] = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, scope.cohortId));
    if (!cohort) throw missingCohort();
  }
  const t = applications;
  const search = filter.search ? searchPattern(filter.search) : undefined;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.submittedAt), row: t, cohort: cohorts }).from(t)
    .innerJoin(cohorts, eq(cohorts.id, t.cohortId)).where(and(
      leader ? eq(t.cohortId, scope.cohortId) : eq(t.userId, scope.userId),
      !leader && filter.cohortId ? eq(t.cohortId, filter.cohortId) : undefined,
      filter.status ? eq(t.status, filter.status) : undefined,
      leader && search ? or(ilike(t.fullName, search), ilike(t.emailSnapshot, search), ilike(t.programmeOfStudy, search)) : undefined,
      beforeCursor(t.submittedAt, t.id, filter.after),
    )).orderBy(desc(t.submittedAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return {
    data: page.map(({ row, cohort }) => leader ? {
      ...summary(row, cohort), userId: row.userId, fullName: row.fullName, email: row.emailSnapshot,
      programmeOfStudy: row.programmeOfStudy, reviewedByUserId: row.reviewedByUserId,
    } : summary(row, cohort)),
    nextCursor,
  };
}

export async function reviewApplications(db: Database, access: Access, cohortId: string, filter: PageFilter & Omit<z.output<typeof reviewQuery>, "cursor">) {
  await access.policy().requireLeader();
  return browseApplications(db, { cohortId }, filter);
}

async function applicationById(db: Database | Transaction, id: string, owner?: string) {
  const [record] = await db.select({ row: applications, cohort: cohorts }).from(applications)
    .innerJoin(cohorts, eq(cohorts.id, applications.cohortId)).where(and(
      eq(applications.id, id), owner ? eq(applications.userId, owner) : undefined,
    ));
  if (!record) throw missingApplication();
  return record;
}

export async function getApplication(db: Database, access: Access, id: string, leader: boolean) {
  const actor = await (leader ? access.policy().requireLeader() : access.policy().requireIdentity());
  const { row, cohort } = await applicationById(db, id, leader ? undefined : actor.userId);
  return details(row, cohort, leader);
}

export async function submitApplication(
  db: Database, access: Access, cohortId: string, input: z.output<typeof newApplication>, requestId: string, key?: string,
) {
  const authorize = (tx: Transaction) => access.authorizeWrite(tx, "identity");
  const create = async (tx: Transaction, actor: Awaited<ReturnType<typeof authorize>>) => {
    const cohort = await lockCohort(tx, cohortId);
    if (!cohort.publishedAt || cohort.lifecycle === "ARCHIVED") throw missingCohort();
    await assertOpenRegistration(tx, cohortId);
    requireNotice(input.privacyNoticeVersion);
    const [row] = await tx.insert(applications).values({
      ...input, cohortId, userId: actor.userId, emailSnapshot: actor.verifiedEmail, consentAt: databaseNow,
    }).onConflictDoNothing({ target: [applications.cohortId, applications.userId] }).returning();
    if (!row) throw new ApiError("CONFLICT", "You already have an application for this cohort.");
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "application.submit", resourceType: "application", resourceId: row.id, requestId,
    });
    return details(row, cohort, false);
  };
  if (key === undefined) return db.transaction(async (tx) => create(tx, await authorize(tx)));

  const identity = await access.policy().requireIdentity();
  let actor: Awaited<ReturnType<typeof authorize>>;
  const result = await withIdempotency(db, {
    actorKey: identity.userId, routeKey: `admissions.submit:${cohortId}`, key, payload: input,
  }, async (tx) => { actor = await authorize(tx); }, async (tx) => {
    const row = await create(tx, actor);
    return { status: 201, data: { id: row.id, status: row.status } };
  });
  const { row, cohort } = await applicationById(db, result.data!.id, identity.userId);
  return details(row, cohort, false);
}

async function lockApplication(tx: Transaction, id: string, version: number, owner?: string) {
  const [row] = await tx.select().from(applications).where(and(
    eq(applications.id, id), owner ? eq(applications.userId, owner) : undefined,
  )).for("no key update");
  if (!row) throw missingApplication();
  if (row.version !== version) throw staleRecord();
  return row;
}

export async function changeOwnApplication(
  db: Database, access: Access, id: string, input: z.output<typeof editApplication>, requestId: string, withdraw = false,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "identity");
    const existing = await applicationById(tx, id, actor.userId);
    const cohort = await lockCohort(tx, existing.row.cohortId);
    const current = await lockApplication(tx, id, input.version, actor.userId);
    if (current.status !== "PENDING") throw new ApiError("CONFLICT", "Only pending applications may be changed.");
    const { version, ...changes } = input;
    if (!withdraw) {
      await assertOpenRegistration(tx, cohort.id);
      requireNotice(input.privacyNoticeVersion ?? current.privacyNoticeVersion);
    }
    const [row] = await tx.update(applications).set({
      ...(withdraw ? { status: "WITHDRAWN" as const } : changes),
      consentAt: !withdraw && input.privacyNoticeVersion ? databaseNow : undefined,
      version: version + 1, updatedAt: databaseNow,
    }).where(eq(applications.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: withdraw ? "application.withdraw" : "application.edit",
      resourceType: "application", resourceId: id, requestId,
    });
    return details(row, cohort, false);
  });
}

export async function decideApplication(
  db: Database, access: Access, id: string, input: z.output<typeof applicationDecision>, requestId: string, key?: string,
) {
  const leader = await access.policy().requireLeader();
  const { row: record } = await applicationById(db, id);
  const authorize = (tx: Transaction) => access.authorizeWrite(tx, "leader", false, record.userId);
  const decide = async (tx: Transaction, actor: Awaited<ReturnType<typeof authorize>>) => {
    const cohort = await lockCohort(tx, record.cohortId);
    const current = await lockApplication(tx, id, input.version);
    if (current.status !== "PENDING") throw new ApiError("CONFLICT", "Only pending applications can be decided.");
    let enrolmentId: string | null = null;
    if (input.decision === "APPROVE") {
      if (!actor.target || !eligibleIdentity(actor.target)) {
        throw new ApiError("CONFLICT", "The applicant needs an enabled, verified personal identity.");
      }
      await activeMembership(tx, current.userId, actor.userId);
      enrolmentId = (await enrol(tx, cohort, actor.target, actor.userId, id)).id;
    }
    const status = input.decision === "APPROVE" ? "APPROVED" : "REJECTED";
    const version = current.version + 1;
    const [row] = await tx.update(applications).set({
      status, version, reviewedAt: databaseNow, reviewedByUserId: actor.userId,
      reviewerNote: input.reviewerNote ?? null, publicDecisionMessage: input.publicDecisionMessage ?? null,
      updatedAt: databaseNow,
    }).where(eq(applications.id, id)).returning();
    const dedupeKey = decisionEmailKey(id, version);
    await enqueueEmail(tx, {
      kind: decisionJobKind, recipientEmail: current.emailSnapshot, recipientUserId: current.userId, dedupeKey,
    }, { applicationId: id, version });
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "application.decision", resourceType: "application", resourceId: id, requestId,
      safeMetadata: { oldStatus: current.status, newStatus: status, enrolmentId },
    });
    return { data: details(row, cohort, true), dedupeKey };
  };
  if (key === undefined) return db.transaction(async (tx) => decide(tx, await authorize(tx)));

  let actor: Awaited<ReturnType<typeof authorize>>;
  const result = await withIdempotency(db, {
    actorKey: leader.userId, routeKey: `admissions.decision:${id}`, key, payload: input,
  }, async (tx) => { actor = await authorize(tx); }, async (tx) => {
    const { data } = await decide(tx, actor);
    return { status: 200, data: { id, status: data.status } };
  });
  const { row, cohort } = await applicationById(db, id);
  return { data: details(row, cohort, true), dedupeKey: result.replayed ? null : decisionEmailKey(id, row.version) };
}

export async function reopen(
  db: Database, access: Access, id: string, input: z.output<typeof reopenApplication>, requestId: string,
) {
  await access.policy().requireLeader();
  const { row: record } = await applicationById(db, id);
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader", false, record.userId);
    const cohort = await lockCohort(tx, record.cohortId);
    const current = await lockApplication(tx, id, input.version);
    if (current.status !== "REJECTED" && current.status !== "WITHDRAWN") {
      throw new ApiError("CONFLICT", "Only rejected or withdrawn applications can be reopened.");
    }
    const [row] = await tx.update(applications).set({
      status: "PENDING", reopenReason: input.reason, reviewedAt: null, reviewedByUserId: null, reviewerNote: null,
      publicDecisionMessage: null, version: current.version + 1, updatedAt: databaseNow,
    }).where(eq(applications.id, id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "application.reopen", resourceType: "application", resourceId: id, requestId,
      safeMetadata: { oldStatus: current.status, newStatus: row.status },
    });
    return details(row, cohort, true);
  });
}
