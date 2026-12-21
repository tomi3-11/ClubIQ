import { apiRoute, ok } from "@/server/http/route";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { parseTimePage } from "@/server/http/pagination";
import { readQuery } from "@/server/http/input";
import { publicCohortQuery } from "@/server/modules/admissions/input";
import { listPublicCohorts } from "@/server/modules/admissions/cohorts";

export const GET = apiRoute(async (request) => {
  const db = getDatabase(runtimeConfig().databaseUrl);
  const page = await listPublicCohorts(db, parseTimePage(readQuery(request, publicCohortQuery)));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
