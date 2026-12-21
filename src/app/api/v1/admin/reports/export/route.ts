import { readQuery } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { exportManyQuery } from "@/server/modules/reports/input";
import { exportReports } from "@/server/modules/reports/export";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  return exportReports(db, access, readQuery(request, exportManyQuery));
});
