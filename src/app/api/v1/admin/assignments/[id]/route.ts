import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editAssignment } from "@/server/modules/assignments/input";
import { updateAssignment } from "@/server/modules/assignments/service";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/assignments/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await updateAssignment(db, access, id, await readJson(request, editAssignment), requestId));
});
