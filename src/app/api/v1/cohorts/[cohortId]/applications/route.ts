import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { newApplication } from "@/server/modules/admissions/input";
import { submitApplication } from "@/server/modules/admissions/applications";

export const POST = apiRoute<RouteContext<"/api/v1/cohorts/[cohortId]/applications">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const cohortId = validate(z.uuid(), (await context.params).cohortId);
  const input = await readJson(request, newApplication);
  return ok(await submitApplication(db, access, cohortId, input, requestId, request.headers.get("Idempotency-Key") ?? undefined), 201);
});
