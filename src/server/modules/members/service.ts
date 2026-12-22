import "server-only";
import { and, asc, count, eq, gt, ilike, inArray, or, sql } from "drizzle-orm";
import type { Access } from "@/server/auth/access";
import { lockUser } from "@/server/auth/adapter";
import { personalEmail } from "@/server/auth/email";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { auditEvents, clubMemberships, cohortEnrolments, sessions, users } from "@/server/db/schema";
import { ApiError, staleRecord } from "@/server/http/errors";
import { searchPattern } from "@/server/http/input";

import { browseApplications } from "@/server/modules/admissions/applications";
import { eligibleIdentity, ownEnrolments, withdrawActiveEnrolments } from "@/server/modules/admissions/enrolments";

type Membership = typeof clubMemberships.$inferSelect;
type User = typeof users.$inferSelect;
type MemberFilter = {
  after?: string; limit: number; role?: Membership["role"]; status?: Membership["status"]; search?: string; eligibleOnly?: boolean;
};

export const missingMember = () => new ApiError("NOT_FOUND", "The member was not found.");
const now = sql`statement_timestamp()`;

export function memberDto(user: User, membership: Membership, admin: boolean) {
  const directory = { userId: user.id, displayName: user.name, role: membership.role, avatar: user.image };
  return admin ? {
    ...directory, email: user.email, status: membership.status, joinedAt: membership.joinedAt.toISOString(),
    removedAt: membership.removedAt?.toISOString() ?? null, version: membership.version,
  } : directory;
}

async function ownDto(db: Database | Transaction, user: User, membership: Membership | null) {
  const [enrolments, applications] = await Promise.all([
    membership?.status === "ACTIVE" ? ownEnrolments(db, user.id, { limit: 25, eligibleOnly: true }) : { data: [], nextCursor: null },
    browseApplications(db, { userId: user.id }, { limit: 25, status: "PENDING" }),
  ]);
  return {
    user: { id: user.id, displayName: user.name, email: user.email, version: user.version },
    membership: membership ? {
      role: membership.role, status: membership.status, version: membership.version,
    } : null,
    enrolments: enrolments.data,
    pendingApplications: applications.data,
    enrolmentsNextCursor: enrolments.nextCursor,
    pendingApplicationsNextCursor: applications.nextCursor,
  };
}

export async function getMe(db: Database, access: Access) {
  const identity = await access.policy().requireIdentity();
  const [row] = await db.select({ user: users, membership: clubMemberships }).from(users)
    .leftJoin(clubMemberships, eq(clubMemberships.userId, users.id)).where(eq(users.id, identity.userId));
  if (!row) throw new ApiError("UNAUTHENTICATED", "Sign in is required.");
  return ownDto(db, row.user, row.membership);
}

export async function updateMe(db: Database, access: Access, input: { displayName: string; version: number }) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "identity");
    if (actor.user.version !== input.version) throw staleRecord();
    const [user] = await tx.update(users).set({
      name: input.displayName, version: input.version + 1, updatedAt: now,
    }).where(eq(users.id, actor.userId)).returning();
    const [membership] = await tx.select().from(clubMemberships).where(eq(clubMemberships.userId, actor.userId));
    return ownDto(tx, user, membership ?? null);
  });
}

async function enrolmentSummary(db: Database, userIds: string[]) {
  const summary = new Map<string, { active: number; completed: number; withdrawn: number }>();
  for (const id of userIds) summary.set(id, { active: 0, completed: 0, withdrawn: 0 });
  if (!userIds.length) return summary;
  const rows = await db.select({ userId: cohortEnrolments.userId, status: cohortEnrolments.status, total: count() })
    .from(cohortEnrolments).where(inArray(cohortEnrolments.userId, userIds)).groupBy(cohortEnrolments.userId, cohortEnrolments.status);
  const keys = { ACTIVE: "active", COMPLETED: "completed", WITHDRAWN: "withdrawn" } as const;
  for (const row of rows) summary.get(row.userId)![keys[row.status]] = row.total;
  return summary;
}

export async function listMembers(db: Database, access: Access, filter: MemberFilter) {
  const actor = await access.policy().requireMember();
  const admin = actor.role === "LEADER";
  if (!admin && (filter.search || filter.role || filter.status || filter.eligibleOnly)) throw new ApiError("FORBIDDEN", "Only leaders can filter members.");
  const term = filter.search ? searchPattern(filter.search) : undefined;
  const rows = await db.select({ user: users, membership: clubMemberships }).from(clubMemberships)
    .innerJoin(users, eq(users.id, clubMemberships.userId))
    .where(and(
      !admin ? eq(clubMemberships.status, "ACTIVE") : filter.status ? eq(clubMemberships.status, filter.status) : undefined,
      filter.role ? eq(clubMemberships.role, filter.role) : undefined,
      filter.after ? gt(clubMemberships.userId, filter.after) : undefined,
      term ? or(ilike(users.email, term), ilike(users.name, term)) : undefined,
    )).orderBy(asc(clubMemberships.userId)).limit(filter.limit + 1);
  const page = rows.slice(0, filter.limit).filter(({ user }) => !filter.eligibleOnly || eligibleIdentity(user));
  const summary = admin ? await enrolmentSummary(db, page.map(({ user }) => user.id)) : undefined;
  return {
    data: page.map(({ user, membership }) => ({
      ...memberDto(user, membership, admin), ...(summary ? { enrolmentSummary: summary.get(user.id) } : {}),
    })),
    after: rows.length > filter.limit ? rows[filter.limit - 1].membership.userId : null,
  };
}

export async function getMember(db: Database, access: Access, userId: string) {
  const actor = await access.policy().requireMember();
  const [row] = await db.select({ user: users, membership: clubMemberships }).from(clubMemberships)
    .innerJoin(users, eq(users.id, clubMemberships.userId)).where(eq(clubMemberships.userId, userId));
  const admin = actor.role === "LEADER";
  if (!row || (!admin && row.membership.status !== "ACTIVE")) throw missingMember();
  const dto = memberDto(row.user, row.membership, admin);
  return admin ? { ...dto, enrolmentSummary: (await enrolmentSummary(db, [userId])).get(userId) } : dto;
}

export async function lockLeadership(tx: Transaction) {
  await tx.execute(sql`select pg_advisory_xact_lock(1936289905, 1)`);
}

async function hasAnotherLeader(tx: Transaction, except?: string) {
  const [active] = await tx.select({ id: clubMemberships.userId }).from(clubMemberships)
    .where(and(eq(clubMemberships.status, "ACTIVE"), eq(clubMemberships.role, "LEADER"),
      except ? sql`${clubMemberships.userId} <> ${except}` : undefined)).limit(1);
  return Boolean(active);
}

export async function bootstrapLeader(db: Database, userId: string, requestId: string, domains?: string) {
  return db.transaction(async (tx) => {
    await lockLeadership(tx);
    const [previous] = await tx.select({ id: auditEvents.id }).from(auditEvents)
      .where(eq(auditEvents.action, "member.bootstrap")).limit(1);
    if (previous || await hasAnotherLeader(tx)) throw new ApiError("CONFLICT", "The initial leader has already been provisioned.");
    const user = await lockUser(tx, userId);
    if (!user || user.disabledAt || !user.emailVerified || personalEmail(user.email, domains) !== user.email) {
      throw new ApiError("FORBIDDEN", "Supply an enabled user ID with a verified personal email.");
    }
    const [membership] = await tx.insert(clubMemberships).values({ userId, role: "LEADER", changedByUserId: userId })
      .onConflictDoNothing().returning();
    if (!membership) throw new ApiError("CONFLICT", "The selected user already has a membership.");
    await recordAuditEvent(tx, {
      action: "member.bootstrap", resourceType: "member", resourceId: userId, requestId,
      safeMetadata: { newRole: "LEADER", newStatus: "ACTIVE" },
    });
    return memberDto(user, membership, true);
  });
}

export async function changeMembership(
  db: Database, access: Access, userId: string, requestId: string,
  input: { role: Membership["role"]; version: number } | { status: Membership["status"]; version: number },
) {
  return db.transaction(async (tx) => {
    await lockLeadership(tx);
    const sensitive = "role" in input || input.status !== "ACTIVE";
    const actor = await access.authorizeWrite(tx, "leader", sensitive, userId);
    const user = actor.target;
    if (!user) throw missingMember();
    const [membership] = await tx.select().from(clubMemberships).where(eq(clubMemberships.userId, userId));
    if (!membership) throw missingMember();
    if (membership.version !== input.version) throw staleRecord();
    const role = "role" in input ? input.role : membership.role;
    const status = "status" in input ? input.status : membership.status;
    if (membership.role === role && membership.status === status) return memberDto(user, membership, true);
    if (status === "ACTIVE" && role === "LEADER") {
      await access.authorizeWrite(tx, "leader", true);
      if (user.disabledAt || personalEmail(user.email, process.env.BLOCKED_EMAIL_DOMAINS) !== user.email) {
        throw new ApiError("CONFLICT", "Leadership requires an enabled identity with a verified personal email.");
      }
    }
    if ("role" in input && membership.status !== "ACTIVE") {
      throw new ApiError("CONFLICT", "Only active members can change roles.");
    }
    if (membership.status === "REMOVED" && status === "SUSPENDED") {
      throw new ApiError("CONFLICT", "Restore the removed membership before suspending it.");
    }
    if (membership.role === "LEADER" && membership.status === "ACTIVE" && (status !== "ACTIVE" || role !== "LEADER")
        && !await hasAnotherLeader(tx, userId)) {
      throw new ApiError("CONFLICT", "The last active leader cannot lose leadership.");
    }
    const [updated] = await tx.update(clubMemberships).set({
      role, status, removedAt: status === "REMOVED" ? now : null, updatedAt: now,
      version: membership.version + 1, changedByUserId: actor.userId,
    }).where(eq(clubMemberships.userId, userId)).returning();
    if (status !== "ACTIVE") await tx.delete(sessions).where(eq(sessions.userId, userId));
    const withdrawn = status === "REMOVED" ? await withdrawActiveEnrolments(tx, userId) : 0;
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "role" in input ? "member.role" : "member.status",
      resourceType: "member", resourceId: userId, requestId,
      safeMetadata: { oldRole: membership.role, newRole: role, oldStatus: membership.status, newStatus: status, withdrawnEnrolments: withdrawn },
    });
    return memberDto(user, updated, true);
  });
}
