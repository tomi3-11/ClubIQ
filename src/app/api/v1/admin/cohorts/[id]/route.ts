import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { editCohort } from "@/server/modules/admissions/input";
import { getCohort, patchCohort } from "@/server/modules/admissions/cohorts";

export const GET = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getCohort(db, access, validate(z.uuid(), (await context.params).id)));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await patchCohort(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, editCohort), requestId));
});
