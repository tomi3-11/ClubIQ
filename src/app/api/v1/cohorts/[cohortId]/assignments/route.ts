import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { assignmentQuery } from "@/server/modules/assignments/input";
import { listAssignments } from "@/server/modules/assignments/service";

export const GET = apiRoute<RouteContext<"/api/v1/cohorts/[cohortId]/assignments">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const cohortId = validate(z.uuid(), (await context.params).cohortId);
  const filter = parseTimePage(readQuery(request, assignmentQuery));
  const page = await listAssignments(db, access, cohortId, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
