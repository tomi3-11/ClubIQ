import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { jobHandlers } from "@/server/jobs/handlers";
import { activeEvaluations, authorizeRefresh, dispatchEvaluation, getEvaluation } from "@/server/modules/evaluation/service";

export const maxDuration = 20;
export const POST = apiRoute<RouteContext<"/api/v1/evaluations/[id]/refresh">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  await authorizeRefresh(db, access, id);
  await dispatchEvaluation(db, jobHandlers, id);
  const run = await getEvaluation(db, access, id);
  return ok(run, activeEvaluations.some((state) => state === run.state) ? 202 : 200);
});
