import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { transitionCohort } from "@/server/modules/admissions/input";
import { moveCohort } from "@/server/modules/admissions/cohorts";

export const POST = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/transition">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await moveCohort(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, transitionCohort), requestId));
});
