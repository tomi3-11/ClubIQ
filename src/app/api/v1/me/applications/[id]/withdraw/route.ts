import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { version } from "@/server/modules/admissions/input";
import { changeOwnApplication } from "@/server/modules/admissions/applications";

export const POST = apiRoute<RouteContext<"/api/v1/me/applications/[id]/withdraw">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const input = await readJson(request, z.strictObject({ version }));
  return ok(await changeOwnApplication(db, access, validate(z.uuid(), (await context.params).id), input, requestId, true));
});
