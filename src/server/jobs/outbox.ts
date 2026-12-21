import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/server/db";
import { outboxJobs, type JobPayload } from "@/server/db/schema";

interface NewJob {
  kind: string;
  dedupeKey: string;
  payload: JobPayload;
  availableAt?: Date;
  maxAttempts?: number;
}

export type JobClaim = {
  id: string;
  kind: string;
  payload: JobPayload;
  attempts: number;
  maxAttempts: number;
  leaseToken: string;
};

export async function enqueueJob(transaction: Transaction, job: NewJob) {
  const [inserted] = await transaction.insert(outboxJobs).values(job)
    .onConflictDoNothing({ target: outboxJobs.dedupeKey })
    .returning({ id: outboxJobs.id });
  if (inserted) return inserted.id;

  const [existing] = await transaction.select({ id: outboxJobs.id, kind: outboxJobs.kind })
    .from(outboxJobs).where(eq(outboxJobs.dedupeKey, job.dedupeKey));
  if (existing?.kind !== job.kind) throw new Error("Outbox deduplication key collision.");
  return existing.id;
}

export async function expireExhaustedJobs(database: Database) {
  const result = await database.execute(sql`
    WITH abandoned AS (
      SELECT id FROM ${outboxJobs}
      WHERE status = 'RUNNING' AND lease_until <= statement_timestamp() AND attempts = max_attempts
      ORDER BY lease_until, id LIMIT 10 FOR UPDATE SKIP LOCKED
    )
    UPDATE ${outboxJobs} AS job SET
      status = 'FAILED', lease_until = NULL, lease_token = NULL,
      last_error_code = 'LEASE_EXPIRED', updated_at = statement_timestamp()
    FROM abandoned WHERE job.id = abandoned.id
  `);
  return result.rowCount ?? 0;
}

export async function claimJob(database: Database, kinds: readonly string[], dedupeKey?: string): Promise<JobClaim | undefined> {
  if (kinds.length === 0) return undefined;
  const kindsSql = sql.join(kinds.map((kind) => sql`${kind}`), sql`, `);
  const leaseToken = randomUUID();
  const { rows: [job] } = await database.execute<JobClaim>(sql`
    WITH candidate AS (
      SELECT id FROM ${outboxJobs}
      WHERE kind IN (${kindsSql}) ${dedupeKey ? sql`and dedupe_key = ${dedupeKey}` : sql.empty()}
        AND attempts < max_attempts AND (
        (status = 'PENDING' AND available_at <= statement_timestamp())
        OR (status = 'RUNNING' AND lease_until <= statement_timestamp())
      )
      ORDER BY CASE WHEN status = 'PENDING' THEN available_at ELSE lease_until END, id
      LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE ${outboxJobs} AS job SET
      status = 'RUNNING', attempts = job.attempts + 1, lease_token = ${leaseToken},
      lease_until = statement_timestamp() + interval '60 seconds',
      updated_at = statement_timestamp()
    FROM candidate WHERE job.id = candidate.id
    RETURNING job.id, job.kind, job.payload, job.attempts,
      job.max_attempts AS "maxAttempts", job.lease_token AS "leaseToken"
  `);
  return job;
}

export function currentLease(job: JobClaim) {
  return and(
    eq(outboxJobs.id, job.id),
    eq(outboxJobs.status, "RUNNING"),
    eq(outboxJobs.leaseToken, job.leaseToken),
    gt(outboxJobs.leaseUntil, sql`clock_timestamp()`),
  );
}

export async function deferJob(database: Database, job: JobClaim, until: Date) {
  const result = await database.update(outboxJobs).set({
    status: "PENDING",
    attempts: sql`${outboxJobs.attempts} - 1`,
    availableAt: until,
    leaseUntil: null,
    leaseToken: null,
    lastErrorCode: null,
    updatedAt: sql`statement_timestamp()`,
  }).where(currentLease(job));
  return result.rowCount === 1;
}

export async function succeedJob(database: Database, job: JobClaim) {
  const result = await database.update(outboxJobs).set({
    status: "SUCCEEDED",
    leaseUntil: null,
    leaseToken: null,
    lastErrorCode: null,
    updatedAt: sql`statement_timestamp()`,
  }).where(currentLease(job));
  return result.rowCount === 1;
}

export async function failJob(database: Database, job: JobClaim): Promise<"retrying" | "failed" | "leaseLost"> {
  const exhausted = job.attempts >= job.maxAttempts;
  const delaySeconds = Math.min(3500, 15 * 2 ** (job.attempts - 1)) + randomInt(0, 16);
  const result = await database.update(outboxJobs).set({
    status: exhausted ? "FAILED" : "PENDING",
    availableAt: exhausted ? sql`statement_timestamp()` : sql`statement_timestamp() + make_interval(secs => ${delaySeconds})`,
    leaseUntil: null,
    leaseToken: null,
    lastErrorCode: "HANDLER_FAILED",
    updatedAt: sql`statement_timestamp()`,
  }).where(currentLease(job));
  if (result.rowCount !== 1) return "leaseLost";
  return exhausted ? "failed" : "retrying";
}
