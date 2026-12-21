import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { nextDraft } from "@/server/modules/curriculum/input";
import { createDraft } from "@/server/modules/curriculum/roadmaps";

export const POST = apiRoute<RouteContext<"/api/v1/admin/roadmaps/[id]/draft">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { revisionId } = await readJson(request, nextDraft);
  return ok(await createDraft(db, access, id, revisionId, requestId), 201);
});
