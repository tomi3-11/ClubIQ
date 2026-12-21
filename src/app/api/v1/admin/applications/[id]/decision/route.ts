import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { dispatchMailAfterResponse } from "@/server/jobs/immediate";
import { applicationDecision } from "@/server/modules/admissions/input";
import { decideApplication } from "@/server/modules/admissions/applications";
import { decisionJobKind } from "@/server/modules/admissions/decision-mail";

export const POST = apiRoute<RouteContext<"/api/v1/admin/applications/[id]/decision">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, applicationDecision);
  const { data, dedupeKey } = await decideApplication(db, access, id, input, requestId, request.headers.get("Idempotency-Key") ?? undefined);
  if (dedupeKey) dispatchMailAfterResponse(db, decisionJobKind, dedupeKey, requestId);
  return ok(data);
});
