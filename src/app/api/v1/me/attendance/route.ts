import { readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { ownAttendanceQuery } from "@/server/modules/reports/input";
import { ownAttendance } from "@/server/modules/reports/attendance";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, ownAttendanceQuery));
  const page = await ownAttendance(db, access, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
