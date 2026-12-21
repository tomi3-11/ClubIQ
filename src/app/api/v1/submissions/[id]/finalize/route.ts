import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { version } from "@/server/modules/admissions/input";
import { ApiError } from "@/server/http/errors";
import { dispatchRunAfterResponse } from "@/server/modules/evaluation/dispatch";
import { latestFinalEvaluation, queueFinal } from "@/server/modules/evaluation/service";
import { finalizeSubmission } from "@/server/modules/assignments/submissions";

export const POST = apiRoute<RouteContext<"/api/v1/submissions/[id]/finalize">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, z.strictObject({ version }));
  const key = request.headers.get("Idempotency-Key");
  if (!key) throw new ApiError("VALIDATION_ERROR", "An Idempotency-Key is required.");
  const result = await finalizeSubmission(db, access, id, input.version, key, requestId, queueFinal);
  if (result.status === 202) {
    const evaluation = await latestFinalEvaluation(db, id);
    if (evaluation && !result.replayed) dispatchRunAfterResponse(db, evaluation.id, requestId);
    return ok({ ...result.data, evaluation }, 202);
  }
  return ok(result.data);
});
