import { apiRoute, ok } from "@/server/http/route";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { validate } from "@/server/http/input";
import { slug } from "@/server/modules/admissions/input";
import { getPublicCohort } from "@/server/modules/admissions/cohorts";

export const GET = apiRoute<RouteContext<"/api/v1/public/cohorts/[slug]">>(async (request, _, context) => {
  const db = getDatabase(runtimeConfig().databaseUrl);
  return ok(await getPublicCohort(db, validate(slug, (await context.params).slug)));
});
