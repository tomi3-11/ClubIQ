import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import { personalEmail } from "@/server/auth/email";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { clubMemberships, emailDeliveries, memberInvites, users } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { cursorTime, timePage, timeCursor } from "@/server/http/pagination";
import { hashInviteToken, sealInviteToken } from "@/server/integrations/email/token";
import { enqueueJob } from "@/server/jobs/outbox";
import { memberDto, staleRecord } from "./service";

export const inviteJobKind = "email.member_invite";
type Invite = typeof memberInvites.$inferSelect;
const currentStatus = sql<Invite["status"]>`case when ${memberInvites.status} = 'PENDING' and
  ${memberInvites.expiresAt} <= statement_timestamp() then 'EXPIRED'::member_invite_status else ${memberInvites.status} end`;

const missingInvite = () => new ApiError("NOT_FOUND", "The invitation was not found.");
const unavailableInvite = () => new ApiError("CONFLICT", "This invitation is no longer available.");

function inviteDto(row: Invite, status = row.status) {
  return {
    id: row.id, email: row.emailNormalized, status, expiresAt: row.expiresAt.toISOString(),
    invitedByUserId: row.invitedByUserId, acceptedByUserId: row.acceptedByUserId,
    acceptedAt: row.acceptedAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(), version: row.version,
  };
}

async function lockInviteEmail(tx: Transaction, email: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`clubiq:invite:${email}`}, 0))`);
}

export async function inviteMember(db: Database, access: Access, email: string, secret: string, requestId: string) {
  if (personalEmail(email, process.env.BLOCKED_EMAIL_DOMAINS) !== email) {
    throw new ApiError("VALIDATION_ERROR", "Enter a personal email address.");
  }
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    await lockInviteEmail(tx, email);
    const [pending] = await tx.select().from(memberInvites).where(and(
      eq(memberInvites.emailNormalized, email), eq(currentStatus, "PENDING"),
    ));
    if (pending) return { data: inviteDto(pending), created: false };

    const [member] = await tx.select({ userId: users.id }).from(users)
      .innerJoin(clubMemberships, eq(users.id, clubMemberships.userId)).where(eq(users.email, email));
    if (member) throw new ApiError("CONFLICT", "This identity already has a membership. Manage it directly.");
    await tx.update(memberInvites).set({
      status: "EXPIRED", updatedAt: sql`statement_timestamp()`, version: sql`${memberInvites.version} + 1`,
    }).where(and(eq(memberInvites.emailNormalized, email), eq(memberInvites.status, "PENDING"), eq(currentStatus, "EXPIRED")));

    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const [row] = await tx.insert(memberInvites).values({
      id, emailNormalized: email, expiresAt: sql`statement_timestamp() + interval '7 days'`,
      tokenHash: hashInviteToken(token), invitedByUserId: actor.userId,
    }).returning();
    const dedupeKey = `member-invite-${id}`;
    const [delivery] = await tx.insert(emailDeliveries).values({
      kind: inviteJobKind, recipientEmail: email, dedupeKey, encryptedToken: sealInviteToken(token, secret, id),
    }).returning({ id: emailDeliveries.id });
    await enqueueJob(tx, { kind: inviteJobKind, dedupeKey, payload: { inviteId: id, deliveryId: delivery.id } });
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "member_invite.create", resourceType: "member_invite", resourceId: id, requestId,
    });
    return { data: inviteDto(row), created: true };
  });
}

export async function acceptInvite(db: Database, access: Access, token: string, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "identity");
    await lockInviteEmail(tx, actor.verifiedEmail);
    const [row] = await tx.select({ invite: memberInvites, status: currentStatus }).from(memberInvites)
      .where(and(eq(memberInvites.tokenHash, hashInviteToken(token)), eq(memberInvites.emailNormalized, actor.verifiedEmail)))
      .for("update");
    if (!row) throw missingInvite();
    if (row.status !== "PENDING") throw unavailableInvite();

    const [membership] = await tx.insert(clubMemberships).values({
      userId: actor.userId, changedByUserId: row.invite.invitedByUserId,
    }).onConflictDoNothing().returning();
    if (!membership) throw new ApiError("CONFLICT", "An existing membership must be managed by a leader.");
    const [accepted] = await tx.update(memberInvites).set({
      status: "ACCEPTED", acceptedByUserId: actor.userId, acceptedAt: sql`statement_timestamp()`,
      updatedAt: sql`statement_timestamp()`, version: row.invite.version + 1,
    }).where(and(eq(memberInvites.id, row.invite.id), eq(currentStatus, "PENDING"))).returning();
    if (!accepted) throw unavailableInvite();
    await clearInviteDelivery(tx, row.invite.id);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "member_invite.accept", resourceType: "member_invite", resourceId: row.invite.id,
      requestId, safeMetadata: { newRole: "MEMBER", newStatus: "ACTIVE" },
    });
    return memberDto(actor.user, membership, false);
  });
}

async function clearInviteDelivery(tx: Transaction, id: string) {
  await tx.update(emailDeliveries).set({
    encryptedToken: null,
    state: sql`case when ${emailDeliveries.state} = 'SENT' then 'SENT'::email_delivery_state else 'FAILED'::email_delivery_state end`,
    nextAttemptAt: null,
    lastErrorCode: sql`case when ${emailDeliveries.state} = 'SENT' then null else 'INVITE_CLOSED' end`,
    updatedAt: sql`statement_timestamp()`,
  }).where(eq(emailDeliveries.dedupeKey, `member-invite-${id}`));
}

export async function revokeInvite(db: Database, access: Access, id: string, version: number, requestId: string) {
  return db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    const [row] = await tx.select({ invite: memberInvites, status: currentStatus }).from(memberInvites)
      .where(eq(memberInvites.id, id)).for("update");
    if (!row) throw missingInvite();
    if (row.invite.version !== version) throw staleRecord();
    if (row.status !== "PENDING") throw unavailableInvite();
    const [revoked] = await tx.update(memberInvites).set({
      status: "REVOKED", updatedAt: sql`statement_timestamp()`, version: version + 1,
    }).where(and(eq(memberInvites.id, id), eq(currentStatus, "PENDING"))).returning();
    if (!revoked) throw unavailableInvite();
    await clearInviteDelivery(tx, id);
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action: "member_invite.revoke", resourceType: "member_invite", resourceId: id, requestId,
      safeMetadata: { oldStatus: "PENDING", newStatus: "REVOKED" },
    });
    return inviteDto(revoked);
  });
}

export async function listInvites(db: Database, access: Access, filter: {
  limit: number; after?: z.infer<typeof timeCursor>; email?: string; status?: Invite["status"];
}) {
  await access.policy().requireLeader();
  const t = memberInvites;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), invite: t, status: currentStatus }).from(t)
    .where(and(
      filter.status ? eq(currentStatus, filter.status) : undefined,
      filter.email ? eq(t.emailNormalized, filter.email) : undefined,
      filter.after ? sql`(${t.createdAt}, ${t.id}) < (${filter.after.time}::timestamptz, ${filter.after.id}::uuid)` : undefined,
    )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return { data: page.map((row) => inviteDto(row.invite, row.status)), nextCursor };
}
