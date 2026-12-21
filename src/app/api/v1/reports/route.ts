import { readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { reportQuery } from "@/server/modules/reports/input";
import { listReports } from "@/server/modules/reports/service";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, reportQuery));
  const page = await listReports(db, access, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
