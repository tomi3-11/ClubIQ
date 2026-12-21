import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { apiRoute, ok } from "@/server/http/route";
import { drainJobs } from "@/server/jobs/drain";
import { jobHandlers } from "@/server/jobs/handlers";
import { requireScheduler } from "@/server/policy/system";

export const runtime = "nodejs";
export const maxDuration = 30;

export const POST = apiRoute(async (request) => {
  const config = runtimeConfig();
  requireScheduler(request, config.jobsSecret);
  const counts = await drainJobs(getDatabase(config.databaseUrl), jobHandlers);
  return ok(counts);
});
