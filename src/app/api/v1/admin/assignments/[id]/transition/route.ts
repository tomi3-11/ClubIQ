import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { moveAssignment } from "@/server/modules/assignments/input";
import { transitionAssignment } from "@/server/modules/assignments/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/assignments/[id]/transition">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await transitionAssignment(db, access, id, await readJson(request, moveAssignment), requestId));
});
