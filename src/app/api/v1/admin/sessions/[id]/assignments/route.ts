import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newAssignment } from "@/server/modules/assignments/input";
import { createAssignment } from "@/server/modules/assignments/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/sessions/[id]/assignments">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, newAssignment, 800_000);
  return ok(await createAssignment(db, access, id, input, requestId), 201);
});
