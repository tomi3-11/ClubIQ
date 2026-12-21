import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage, pageQuery } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { attendanceRecords } from "@/server/modules/reports/input";
import { recordAttendance, roster } from "@/server/modules/reports/attendance";

export const GET = apiRoute<RouteContext<"/api/v1/admin/sessions/[id]/attendance">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, z.strictObject(pageQuery)));
  const page = await roster(db, access, id, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const PUT = apiRoute<RouteContext<"/api/v1/admin/sessions/[id]/attendance">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await recordAttendance(db, access, id, await readJson(request, attendanceRecords, 160_000), requestId));
});
