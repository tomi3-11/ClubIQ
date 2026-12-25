import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { submissionGrade } from "@/server/modules/assignments/input";
import { reviewSubmission } from "@/server/modules/assignments/submissions";

export const POST = apiRoute<RouteContext<"/api/v1/admin/submissions/[id]/review">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await reviewSubmission(db, access, id, await readJson(request, submissionGrade, 340_000), requestId));
});
