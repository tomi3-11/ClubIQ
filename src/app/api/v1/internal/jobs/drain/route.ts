import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { clearExpiredOperationalData } from "@/server/db/maintenance";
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
  await Promise.all([reconcileExpiredEvaluations(db), clearExpiredOperationalData(db)]);
  const counts = await drainJobs(db, jobHandlers);
  if (process.env.API_REQUEST_LOGGING === "true") console.info(JSON.stringify({ event: "job_drain", ...counts }));
  return ok(counts);
});
