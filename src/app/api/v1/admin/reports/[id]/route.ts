import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editReport } from "@/server/modules/reports/input";
import { changeReport } from "@/server/modules/reports/service";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/reports/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await changeReport(db, access, id, await readJson(request, editReport), requestId));
});
