import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { editSemester } from "@/server/modules/admissions/input";
import { patchSemester } from "@/server/modules/admissions/cohorts";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/semesters/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await patchSemester(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, editSemester), requestId));
});
