import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { version } from "@/server/modules/admissions/input";
import { changeReport } from "@/server/modules/reports/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/reports/[id]/unpublish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, z.strictObject({ version }));
  return ok(await changeReport(db, access, id, { version: input.version, operation: "unpublish" }, requestId));
});
