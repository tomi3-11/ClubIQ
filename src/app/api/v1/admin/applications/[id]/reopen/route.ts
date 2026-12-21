import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { reopenApplication } from "@/server/modules/admissions/input";
import { reopen } from "@/server/modules/admissions/applications";

export const POST = apiRoute<RouteContext<"/api/v1/admin/applications/[id]/reopen">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await reopen(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, reopenApplication), requestId));
});
