import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { version } from "@/server/modules/admissions/input";
import { publishReport } from "@/server/modules/reports/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/report-revisions/[id]/publish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, z.strictObject({ version }));
  return ok(await publishReport(db, access, id, input.version, requestId));
});
