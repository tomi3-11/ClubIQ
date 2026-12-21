import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { cloneSuite } from "@/server/modules/evaluation/test-cases";
import { cloneAssignmentDraft } from "@/server/modules/assignments/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/assignments/[id]/draft">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await cloneAssignmentDraft(db, access, id, requestId, cloneSuite), 201);
});
