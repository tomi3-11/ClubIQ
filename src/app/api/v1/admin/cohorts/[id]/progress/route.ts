import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { cohortProgressQuery } from "@/server/modules/assignments/input";
import { cohortProgress } from "@/server/modules/assignments/progress";

export const GET = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/progress">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, cohortProgressQuery));
  const page = await cohortProgress(db, access, id, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
