import { readJson } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newReport } from "@/server/modules/reports/input";
import { createReport } from "@/server/modules/reports/service";

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  const input = await readJson(request, newReport, 280_000);
  return ok(await createReport(db, access, input, requestId), 201);
});
