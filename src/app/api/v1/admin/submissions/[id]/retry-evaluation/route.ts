import { z } from "zod";
import { ApiError } from "@/server/http/errors";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { dispatchRunAfterResponse } from "@/server/modules/evaluation/dispatch";
import { retryFinal, retryInput } from "@/server/modules/evaluation/service";

export const maxDuration = 20;
export const POST = apiRoute<RouteContext<"/api/v1/admin/submissions/[id]/retry-evaluation">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, retryInput);
  const key = request.headers.get("Idempotency-Key");
  if (!key) throw new ApiError("VALIDATION_ERROR", "An Idempotency-Key is required.");
  const run = await retryFinal(db, access, id, input, key, requestId);
  dispatchRunAfterResponse(db, run.id, requestId);
  return ok(run, 202);
});
