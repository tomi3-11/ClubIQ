import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { apiRoute, ok } from "@/server/http/route";
import { drainJobs } from "@/server/jobs/drain";
import { jobHandlers } from "@/server/jobs/handlers";
import { reconcileExpiredEvaluations } from "@/server/modules/evaluation/jobs";
import { requireScheduler } from "@/server/policy/system";

export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = apiRoute(async (request) => {
  const config = runtimeConfig();
  requireScheduler(request, config.jobsSecret);
  const db = getDatabase(config.databaseUrl);
  await reconcileExpiredEvaluations(db);
  const counts = await drainJobs(db, jobHandlers);
  return ok(counts);
});
