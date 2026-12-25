import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { getEvaluation, manualReviewOnly } from "@/server/modules/evaluation/service";

export const POST = apiRoute<RouteContext<"/api/v1/evaluations/[id]/refresh">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  await getEvaluation(db, access, id);
  throw manualReviewOnly();
});
