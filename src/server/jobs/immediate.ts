import "server-only";
import { after } from "next/server";
import type { Database } from "@/server/db";
import { dispatchQueuedJob } from "./drain";
import { jobHandlers } from "./handlers";

export function dispatchAfterResponse(db: Database, kind: string, dedupeKey: string, requestId: string) {
  after(async () => {
    try {
      await dispatchQueuedJob(db, jobHandlers, kind, dedupeKey);
    } catch {
      console.error(JSON.stringify({ event: "job_dispatch_error", requestId, kind }));
    }
  });
}

export function dispatchMailAfterResponse(db: Database, kind: string, dedupeKey: string, requestId: string) {
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) dispatchAfterResponse(db, kind, dedupeKey, requestId);
}
