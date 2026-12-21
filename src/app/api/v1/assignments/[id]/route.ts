import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { getAssignment } from "@/server/modules/assignments/service";

export const GET = apiRoute<RouteContext<"/api/v1/assignments/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getAssignment(db, access, id));
});
