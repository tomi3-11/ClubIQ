import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { getSubmission } from "@/server/modules/assignments/submissions";
import { manualReviewOnly } from "@/server/modules/evaluation/service";

export const POST = apiRoute<RouteContext<"/api/v1/submissions/[id]/runs">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  await getSubmission(db, access, id, true);
  throw manualReviewOnly();
});
