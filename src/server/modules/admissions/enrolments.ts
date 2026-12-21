import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import { personalEmail } from "@/server/auth/email";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { clubMemberships, cohortEnrolments, cohorts, users } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { beforeCursor, cursorTime, timePage } from "@/server/http/pagination";
import { assertOpenEnrolment, cohortSummary, countActive, databaseNow, lockCohort, missingCohort, type Cohort } from "./cohorts";
import type { directEnrolment, editEnrolment, enrolmentQuery, PageFilter } from "./input";

type Enrolment = typeof cohortEnrolments.$inferSelect;
type User = typeof users.$inferSelect;
const missingEnrolment = () => new ApiError("NOT_FOUND", "The enrolment was not found.");

export function eligibleIdentity(user: User | undefined) {
  return Boolean(user && user.emailVerified && !user.disabledAt && personalEmail(user.email, process.env.BLOCKED_EMAIL_DOMAINS) === user.email);
}

function enrolmentDto(row: Enrolment) {
  return {
    id: row.id, cohortId: row.cohortId, status: row.status, version: row.version,
    enrolledAt: row.enrolledAt.toISOString(), completedAt: row.completedAt?.toISOString() ?? null,
    withdrawnAt: row.withdrawnAt?.toISOString() ?? null,
  };
}

function adminEnrolment(row: Enrolment, user: User) {
  return { ...enrolmentDto(row), userId: user.id, displayName: user.name, email: user.email,
    approvedApplicationId: row.approvedApplicationId, createdByUserId: row.createdByUserId, note: row.leaderNote };
}

export async function ownEnrolments(db: Database | Transaction, userId: string, filter: PageFilter & { eligibleOnly?: boolean; cohortSlug?: string }) {
  const t = cohortEnrolments;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.enrolledAt), row: t, cohort: cohorts }).from(t)
    .innerJoin(cohorts, eq(cohorts.id, t.cohortId)).where(and(
      eq(t.userId, userId), filter.eligibleOnly ? inArray(t.status, ["ACTIVE", "COMPLETED"]) : undefined,
      filter.cohortSlug ? eq(cohorts.slug, filter.cohortSlug) : undefined,
      beforeCursor(t.enrolledAt, t.id, filter.after),
    )).orderBy(desc(t.enrolledAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, cohort }) => ({ ...enrolmentDto(row), cohort: cohortSummary(cohort) })), nextCursor };
}

export async function listEnrolments(db: Database, access: Access, cohortId: string, filter: PageFilter & Omit<z.output<typeof enrolmentQuery>, "cursor">) {
  await access.policy().requireLeader();
  const [cohort] = await db.select({ id: cohorts.id }).from(cohorts).where(eq(cohorts.id, cohortId));
  if (!cohort) throw missingCohort();
  const t = cohortEnrolments;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.enrolledAt), row: t, user: users }).from(t)
    .innerJoin(users, eq(users.id, t.userId)).where(and(
      eq(t.cohortId, cohortId), filter.status ? eq(t.status, filter.status) : undefined,
      beforeCursor(t.enrolledAt, t.id, filter.after),
    )).orderBy(desc(t.enrolledAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map(({ row, user }) => adminEnrolment(row, user)), nextCursor };
}

async function currentEnrolment(tx: Transaction, userId: string, cohortId: string) {
  const [row] = await tx.select().from(cohortEnrolments)
    .where(and(eq(cohortEnrolments.userId, userId), eq(cohortEnrolments.cohortId, cohortId))).for("no key update");
  return row;
}

async function capacityAvailable(tx: Transaction, cohort: Cohort) {
  if (cohort.capacity !== null && await countActive(tx, cohort.id) >= cohort.capacity) {
    throw new ApiError("CONFLICT", "This cohort has reached its capacity.");
  }
}

export async function activeMembership(tx: Transaction, userId: string, actorUserId?: string) {
  const [membership] = await tx.select().from(clubMemberships).where(eq(clubMemberships.userId, userId));
  if (membership ? membership.status !== "ACTIVE" : !actorUserId) {
    throw new ApiError("CONFLICT", "An active club membership is required. Restore suspended or removed memberships first.");
  }
  if (!membership && actorUserId) await tx.insert(clubMemberships).values({ userId, changedByUserId: actorUserId });
}

// The caller holds the user and cohort locks. An approval can reuse an active enrolment
// and explicitly re-admit a withdrawn student after a fresh capacity check.
export async function enrol(tx: Transaction, cohort: Cohort, user: User, actorUserId: string, applicationId?: string, note?: string) {
  assertOpenEnrolment(cohort);
  const current = await currentEnrolment(tx, user.id, cohort.id);
  if (current?.status === "ACTIVE" && applicationId) {
    const [row] = await tx.update(cohortEnrolments).set({
      approvedApplicationId: applicationId, updatedAt: databaseNow, version: current.version + 1,
    }).where(eq(cohortEnrolments.id, current.id)).returning();
    return row;
  }
  if (current && (current.status === "COMPLETED" || !applicationId)) {
    throw new ApiError("CONFLICT", "This enrolment already exists. Use the enrolment status action to restore a withdrawn record.");
  }
  await capacityAvailable(tx, cohort);
  if (current) {
    const [row] = await tx.update(cohortEnrolments).set({
      status: "ACTIVE", withdrawnAt: null, approvedApplicationId: applicationId,
      updatedAt: databaseNow, version: current.version + 1,
    }).where(eq(cohortEnrolments.id, current.id)).returning();
    return row;
  }
  const [row] = await tx.insert(cohortEnrolments).values({
    cohortId: cohort.id, userId: user.id, createdByUserId: actorUserId, approvedApplicationId: applicationId, leaderNote: note,
  }).returning();
  return row;
}

export async function directEnrol(db: Database, access: Access, cohortId: string, input: z.output<typeof directEnrolment>, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader", false, input.userId);
    if (!actor.target) throw new ApiError("NOT_FOUND", "The member was not found.");
    if (!eligibleIdentity(actor.target)) throw new ApiError("CONFLICT", "This member needs an enabled, verified personal identity.");
    const cohort = await lockCohort(tx, cohortId);
    await activeMembership(tx, input.userId);
    const row = await enrol(tx, cohort, actor.target, actor.userId, undefined, input.note);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "enrolment.create", resourceType: "enrolment", resourceId: row.id,
      requestId, safeMetadata: { cohortId, newStatus: "ACTIVE", noteRecorded: Boolean(input.note) },
    });
    return adminEnrolment(row, actor.target);
  });
}

export async function changeEnrolment(
  db: Database, access: Access, cohortId: string, userId: string, input: z.output<typeof editEnrolment>, requestId: string,
) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader", false, userId);
    if (!actor.target) throw missingEnrolment();
    const cohort = await lockCohort(tx, cohortId);
    const current = await currentEnrolment(tx, userId, cohortId);
    if (!current) throw missingEnrolment();
    if (current.version !== input.version) throw staleRecord();
    if (current.status === input.status) return adminEnrolment(current, actor.target);
    const restoring = current.status === "WITHDRAWN" && input.status === "ACTIVE";
    const closing = current.status === "ACTIVE" && (input.status === "COMPLETED" || input.status === "WITHDRAWN");
    if (!restoring && !closing) throw new ApiError("CONFLICT", "Invalid enrolment status transition.");
    if (restoring) {
      assertOpenEnrolment(cohort);
      if (!eligibleIdentity(actor.target)) throw new ApiError("CONFLICT", "This member needs an enabled, verified personal identity.");
      await activeMembership(tx, userId);
      await capacityAvailable(tx, cohort);
    }
    const [row] = await tx.update(cohortEnrolments).set({
      status: input.status, withdrawnAt: input.status === "WITHDRAWN" ? databaseNow : null,
      completedAt: input.status === "COMPLETED" ? databaseNow : null, leaderNote: input.reason,
      version: current.version + 1, updatedAt: databaseNow,
    }).where(eq(cohortEnrolments.id, current.id)).returning();
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "enrolment.status", resourceType: "enrolment", resourceId: row.id,
      requestId, safeMetadata: { cohortId, oldStatus: current.status, newStatus: input.status },
    });
    return adminEnrolment(row, actor.target);
  });
}

export async function withdrawActiveEnrolments(tx: Transaction, userId: string) {
  const active = and(eq(cohortEnrolments.userId, userId), eq(cohortEnrolments.status, "ACTIVE"));
  const rows = await tx.select({ id: cohortEnrolments.cohortId }).from(cohortEnrolments).where(active);
  if (!rows.length) return 0;
  await tx.select({ id: cohorts.id }).from(cohorts).where(inArray(cohorts.id, rows.map(({ id }) => id)))
    .orderBy(asc(cohorts.id)).for("no key update");
  const result = await tx.update(cohortEnrolments).set({
    status: "WITHDRAWN", withdrawnAt: databaseNow, updatedAt: databaseNow, version: sql`${cohortEnrolments.version} + 1`,
  }).where(active);
  return result.rowCount ?? 0;
}
