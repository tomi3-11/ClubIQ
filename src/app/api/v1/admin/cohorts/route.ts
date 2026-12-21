import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { readJson, readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { cohortQuery, newCohort } from "@/server/modules/admissions/input";
import { listCohorts, createCohort } from "@/server/modules/admissions/cohorts";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const page = await listCohorts(db, access, parseTimePage(readQuery(request, cohortQuery)));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  return ok(await createCohort(db, access, await readJson(request, newCohort), requestId), 201);
});
