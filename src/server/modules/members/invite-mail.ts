import "server-only";
import { and, eq, exists, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db";
import { emailDeliveries, memberInvites, outboxJobs } from "@/server/db/schema";
import { emailConfig, MailError, reserveEmail, type MailSender } from "@/server/integrations/email/send";
import { openInviteToken } from "@/server/integrations/email/token";
import { currentLease, type JobClaim } from "@/server/jobs/outbox";

const payloadSchema = z.strictObject({ inviteId: z.uuid(), deliveryId: z.uuid() });

export async function deliverInvite(db: Database, job: JobClaim, signal: AbortSignal, options: {
  origin: string;
  secret: string;
  limits: Pick<ReturnType<typeof emailConfig>, "day" | "month" | "reserve">;
  send: MailSender;
}) {
  const { inviteId, deliveryId } = payloadSchema.parse(job.payload);
  const lease = exists(db.select({ id: outboxJobs.id }).from(outboxJobs).where(currentLease(job)));
  const match = and(eq(emailDeliveries.id, deliveryId), lease);
  const finish = (state: "FAILED" | "SENT" | "DEFERRED", code: string | null, retryAt: Date | null, providerId?: string) =>
    db.update(emailDeliveries).set({
      state, lastErrorCode: code, nextAttemptAt: retryAt, providerMessageId: providerId,
      encryptedToken: state === "DEFERRED" ? undefined : null, updatedAt: sql`statement_timestamp()`,
    }).where(and(match, eq(emailDeliveries.state, "SENDING")));
  const [item] = await db.select({
    invite: memberInvites, delivery: emailDeliveries, now: sql<Date>`statement_timestamp()`.mapWith(memberInvites.createdAt),
  }).from(emailDeliveries).innerJoin(memberInvites, eq(memberInvites.id, inviteId))
    .where(and(match, eq(emailDeliveries.dedupeKey, `member-invite-${inviteId}`)));
  if (!item || item.delivery.state === "SENT" || item.delivery.state === "FAILED") return;
  const { invite, delivery, now } = item;
  const reconcile = delivery.firstAttemptAt && now.getTime() >= delivery.firstAttemptAt.getTime() + 23 * 3600_000;
  if (reconcile || invite.status !== "PENDING" || invite.expiresAt <= now || !delivery.encryptedToken) {
    await db.update(emailDeliveries).set({
      state: "FAILED", lastErrorCode: reconcile ? "RECONCILE_REQUIRED" : "INVITE_CLOSED",
      nextAttemptAt: null, encryptedToken: null, updatedAt: sql`statement_timestamp()`,
    }).where(match);
    return;
  }

  let token: string;
  try {
    token = openInviteToken(delivery.encryptedToken, options.secret, inviteId);
  } catch {
    await db.update(emailDeliveries).set({
      state: "FAILED", lastErrorCode: "DELIVERY_SECRET_INVALID", nextAttemptAt: null,
      encryptedToken: null, updatedAt: sql`statement_timestamp()`,
    }).where(match);
    return;
  }

  try {
    const prepared = await db.transaction(async (tx) => {
      await reserveEmail(tx, options.limits, false);
      const rows = await tx.update(emailDeliveries).set({
        state: "SENDING", attempts: sql`${emailDeliveries.attempts} + 1`,
        firstAttemptAt: sql`coalesce(${emailDeliveries.firstAttemptAt}, statement_timestamp())`,
        nextAttemptAt: null, updatedAt: sql`statement_timestamp()`,
      }).where(and(match, eq(emailDeliveries.encryptedToken, delivery.encryptedToken!))).returning({ id: emailDeliveries.id });
      return rows.length === 1;
    });
    if (!prepared) return;
  } catch (error) {
    if (!(error instanceof MailError) || !error.retryAt) throw error;
    const until = new Date(Math.min(error.retryAt.getTime(), invite.expiresAt.getTime()));
    await db.update(emailDeliveries).set({
      state: "DEFERRED", lastErrorCode: error.code, nextAttemptAt: until, updatedAt: sql`statement_timestamp()`,
    }).where(and(match, eq(emailDeliveries.encryptedToken, delivery.encryptedToken)));
    return until;
  }

  const link = `${options.origin}/invite/accept#token=${token}`;
  try {
    const id = await options.send({
      to: delivery.recipientEmail, subject: "You’re invited to join ClubIQ",
      text: `Sign in to ClubIQ with this personal email address to accept your invitation:\n\n${link}\n\nThe invitation expires after seven days.`,
    }, delivery.dedupeKey, signal);
    await finish("SENT", null, null, id);
  } catch (error) {
    if (error instanceof MailError && error.code === "EMAIL_REJECTED") {
      await finish("FAILED", error.code, null);
      return;
    }
    if (error instanceof MailError && error.retryAt) {
      const until = new Date(Math.min(error.retryAt.getTime(), invite.expiresAt.getTime()));
      await finish("DEFERRED", error.code, until);
      return until;
    }
    if (job.attempts === job.maxAttempts) {
      await finish("FAILED", "RECONCILE_REQUIRED", null);
      return;
    }
    await finish("DEFERRED", "EMAIL_UNCERTAIN", null);
    throw error;
  }
}
