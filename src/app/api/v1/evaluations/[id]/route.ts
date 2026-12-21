import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { getEvaluation } from "@/server/modules/evaluation/service";

export const GET = apiRoute<RouteContext<"/api/v1/evaluations/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getEvaluation(db, access, validate(z.uuid(), (await context.params).id)));
});
