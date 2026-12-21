import "server-only";
import { after } from "next/server";
import type { Database } from "@/server/db";
import { jobHandlers } from "@/server/jobs/handlers";
import { dispatchEvaluation } from "./service";

export function dispatchRunAfterResponse(db: Database, id: string, requestId: string) {
  after(async () => {
    try {
      await dispatchEvaluation(db, jobHandlers, id);
    } catch {
      console.error(JSON.stringify({ event: "evaluation_dispatch_error", requestId }));
    }
  });
}
