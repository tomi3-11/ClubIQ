import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editSession } from "@/server/modules/curriculum/input";
import { updateSession } from "@/server/modules/curriculum/sessions";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/sessions/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await updateSession(db, access, id, await readJson(request, editSession), requestId));
});
