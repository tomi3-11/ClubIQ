import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { exportOneQuery } from "@/server/modules/reports/input";
import { exportReports } from "@/server/modules/reports/export";

export const GET = apiRoute<RouteContext<"/api/v1/admin/reports/[id]/export">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { revisionId, ...options } = readQuery(request, exportOneQuery);
  return exportReports(db, access, options, { id, revisionId });
});
