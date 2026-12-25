import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { manualReviewOnly } from "@/server/modules/evaluation/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/submissions/[id]/retry-evaluation">>(async (request, _, context) => {
  const { access } = privateRequest(request);
  validate(z.uuid(), (await context.params).id);
  await access.policy().requireLeader();
  throw manualReviewOnly();
});
