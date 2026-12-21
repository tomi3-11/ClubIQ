import "server-only";
import type { Database } from "@/server/db";
import { claimJob, deferJob, expireExhaustedJobs, failJob, succeedJob, type JobClaim } from "./outbox";

// Handlers must be idempotent and pass the signal through to vendor requests.
type JobHandler = (job: JobClaim, signal: AbortSignal) => Promise<void | Date>;
export type JobHandlers = ReadonlyMap<string, JobHandler>;

async function dispatch(database: Database, handlers: JobHandlers, job: JobClaim, timeout: number) {
  let deferTo: Date | void;
  try {
    const handler = handlers.get(job.kind);
    if (!handler) throw new Error("Job handler is missing.");
    deferTo = await handler(job, AbortSignal.timeout(timeout));
  } catch {
    return failJob(database, job);
  }
  if (deferTo) return await deferJob(database, job, deferTo) ? "retrying" : "leaseLost";
  return await succeedJob(database, job) ? "succeeded" : "leaseLost";
}

export async function dispatchQueuedJob(database: Database, handlers: JobHandlers, kind: string, dedupeKey: string) {
  const job = await claimJob(database, [kind], dedupeKey);
  if (job) await dispatch(database, handlers, job, 5_000);
}

export async function drainJobs(database: Database, handlers: JobHandlers) {
  const deadline = performance.now() + 12_000;
  const counts = {
    claimed: 0, succeeded: 0, retrying: 0, failed: await expireExhaustedJobs(database), leaseLost: 0,
  };
  const kinds = [...handlers.keys()];

  while (counts.claimed < 5 && performance.now() < deadline) {
    const job = await claimJob(database, kinds);
    if (!job) break;
    counts.claimed++;

    const remaining = Math.max(1, Math.ceil(deadline - performance.now()));
    counts[await dispatch(database, handlers, job, Math.min(8_000, remaining))]++;
  }
  return counts;
}
