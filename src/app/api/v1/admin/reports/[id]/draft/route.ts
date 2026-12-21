import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { createReportDraft } from "@/server/modules/reports/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/reports/[id]/draft">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await createReportDraft(db, access, id, requestId), 201);
});
