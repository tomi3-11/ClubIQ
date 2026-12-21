import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editReportRevision } from "@/server/modules/reports/input";
import { getReportRevision, updateReportRevision } from "@/server/modules/reports/service";

export const GET = apiRoute<RouteContext<"/api/v1/admin/report-revisions/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getReportRevision(db, access, id));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/report-revisions/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, editReportRevision, 280_000);
  return ok(await updateReportRevision(db, access, id, input, requestId));
});
