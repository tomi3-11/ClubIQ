import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { editEnrolment } from "@/server/modules/admissions/input";
import { changeEnrolment } from "@/server/modules/admissions/enrolments";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/enrolments/[userId]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const { id, userId } = validate(z.strictObject({ id: z.uuid(), userId: z.uuid() }), await context.params);
  return ok(await changeEnrolment(db, access, id, userId, await readJson(request, editEnrolment), requestId));
});
