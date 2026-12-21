import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { dispatchRunAfterResponse } from "@/server/modules/evaluation/dispatch";
import { runInput, startPractice } from "@/server/modules/evaluation/service";

export const maxDuration = 20;
export const POST = apiRoute<RouteContext<"/api/v1/submissions/[id]/runs">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const run = await startPractice(db, access, id, await readJson(request, runInput, 140_000), requestId);
  dispatchRunAfterResponse(db, run.id, requestId);
  return ok(run, 202);
});
