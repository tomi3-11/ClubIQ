import "server-only";
import { and, eq, exists, inArray, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/server/db";
import { emailDeliveries, outboxJobs } from "@/server/db/schema";
import { currentLease, enqueueJob, type JobClaim } from "@/server/jobs/outbox";
import type { JobPayload } from "@/server/db/schema";
import { emailConfig, MailError, reserveEmail, type Mail, type MailSender } from "./send";

export type Delivery = typeof emailDeliveries.$inferSelect;
export type DeliveryTransport = {
  limits: Pick<ReturnType<typeof emailConfig>, "day" | "month" | "reserve">;
  send: MailSender;
};

export async function enqueueEmail(
  tx: Transaction,
  input: Pick<typeof emailDeliveries.$inferInsert, "kind" | "recipientUserId" | "recipientEmail" | "dedupeKey" | "encryptedToken">,
  payload: JobPayload,
) {
  const [delivery] = await tx.insert(emailDeliveries).values(input).returning({ id: emailDeliveries.id });
  await enqueueJob(tx, { kind: input.kind, dedupeKey: input.dedupeKey, payload: { ...payload, deliveryId: delivery.id } });
}

export async function deliverEmail(
  db: Database, job: JobClaim, signal: AbortSignal, options: DeliveryTransport,
  deliveryId: string, dedupeKey: string,
  prepare: (delivery: Delivery, now: Date) => Promise<{ mail: Omit<Mail, "to">; expiresAt?: Date } | { error: string }>,
) {
  const lease = exists(db.select({ id: outboxJobs.id }).from(outboxJobs).where(currentLease(job)));
  const matching = and(
    eq(emailDeliveries.id, deliveryId), eq(emailDeliveries.dedupeKey, dedupeKey), eq(emailDeliveries.kind, job.kind), lease,
  );
  const pending = and(matching, inArray(emailDeliveries.state, ["QUEUED", "SENDING", "DEFERRED"]));
  const [item] = await db.select({
    delivery: emailDeliveries, now: sql<Date>`statement_timestamp()`.mapWith(emailDeliveries.createdAt),
  }).from(emailDeliveries).where(pending);
  if (!item) return;
  const { delivery, now } = item;
  const stop = async (code: string) => {
    await db.update(emailDeliveries).set({
      state: "FAILED", lastErrorCode: code, nextAttemptAt: null, encryptedToken: null, updatedAt: sql`statement_timestamp()`,
    }).where(pending);
  };
  // Resend retains idempotency keys for 24 hours. Stop conservatively before that window closes.
  if (delivery.firstAttemptAt && now.getTime() >= delivery.firstAttemptAt.getTime() + 23 * 3600_000) {
    return stop("RECONCILE_REQUIRED");
  }
  const message = await prepare(delivery, now);
  if ("error" in message) return stop(message.error);
  const finish = (state: "FAILED" | "SENT" | "DEFERRED", code: string | null, retryAt: Date | null, providerId?: string) =>
    db.update(emailDeliveries).set({
      state, lastErrorCode: code, nextAttemptAt: retryAt, providerMessageId: providerId,
      encryptedToken: state === "DEFERRED" ? undefined : null, updatedAt: sql`statement_timestamp()`,
    }).where(and(matching, eq(emailDeliveries.state, "SENDING")));
  const boundedRetry = (date: Date) => new Date(Math.min(date.getTime(), message.expiresAt?.getTime() ?? Infinity));

  try {
    const reserved = await db.transaction(async (tx) => {
      const [reserved] = await tx.update(emailDeliveries).set({
        state: "SENDING", attempts: sql`${emailDeliveries.attempts} + 1`,
        firstAttemptAt: sql`coalesce(${emailDeliveries.firstAttemptAt}, statement_timestamp())`,
        nextAttemptAt: null, updatedAt: sql`statement_timestamp()`,
      }).where(pending).returning({ id: emailDeliveries.id });
      if (reserved) await reserveEmail(tx, options.limits, false);
      return reserved;
    });
    if (!reserved) return;
  } catch (error) {
    if (!(error instanceof MailError) || !error.retryAt) throw error;
    const until = boundedRetry(error.retryAt);
    await db.update(emailDeliveries).set({
      state: "DEFERRED", lastErrorCode: error.code, nextAttemptAt: until, updatedAt: sql`statement_timestamp()`,
    }).where(pending);
    return until;
  }

  let id: string;
  try {
    id = await options.send({ to: delivery.recipientEmail, ...message.mail }, delivery.dedupeKey, signal);
  } catch (error) {
    if (error instanceof MailError && error.code === "EMAIL_REJECTED") {
      await finish("FAILED", error.code, null);
      return;
    }
    if (error instanceof MailError && error.retryAt) {
      const until = boundedRetry(error.retryAt);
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
  await finish("SENT", null, null, id);
}
