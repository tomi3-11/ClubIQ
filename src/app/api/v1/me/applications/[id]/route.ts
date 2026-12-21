import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { editApplication } from "@/server/modules/admissions/input";
import { changeOwnApplication, getApplication } from "@/server/modules/admissions/applications";

export const GET = apiRoute<RouteContext<"/api/v1/me/applications/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getApplication(db, access, validate(z.uuid(), (await context.params).id), false));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/me/applications/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await changeOwnApplication(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, editApplication), requestId));
});
