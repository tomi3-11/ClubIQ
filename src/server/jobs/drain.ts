import "server-only";
import type { Database } from "@/server/db";
import { claimJob, expireExhaustedJobs, failJob, succeedJob, type JobClaim } from "./outbox";

// Handlers must be idempotent and pass the signal through to vendor requests.
type JobHandler = (job: JobClaim, signal: AbortSignal) => Promise<void>;
export type JobHandlers = ReadonlyMap<string, JobHandler>;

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

    try {
      const handler = handlers.get(job.kind);
      if (!handler) throw new Error("Job handler is missing.");
      const remaining = Math.max(1, Math.ceil(deadline - performance.now()));
      await handler(job, AbortSignal.timeout(Math.min(8_000, remaining)));
    } catch {
      counts[await failJob(database, job)]++;
      continue;
    }

    const succeeded = await succeedJob(database, job);
    counts[succeeded ? "succeeded" : "leaseLost"]++;
  }
  return counts;
}
