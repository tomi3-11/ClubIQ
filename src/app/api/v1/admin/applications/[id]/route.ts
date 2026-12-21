import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { validate } from "@/server/http/input";
import { getApplication } from "@/server/modules/admissions/applications";

export const GET = apiRoute<RouteContext<"/api/v1/admin/applications/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getApplication(db, access, validate(z.uuid(), (await context.params).id), true));
});
