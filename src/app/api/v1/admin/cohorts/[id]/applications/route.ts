import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { reviewQuery } from "@/server/modules/admissions/input";
import { reviewApplications } from "@/server/modules/admissions/applications";

export const GET = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/applications">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, reviewQuery));
  const page = await reviewApplications(db, access, validate(z.uuid(), (await context.params).id), filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
