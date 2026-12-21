import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { sessionQuery } from "@/server/modules/curriculum/input";
import { listSessions } from "@/server/modules/curriculum/sessions";

export const GET = apiRoute<RouteContext<"/api/v1/cohorts/[cohortId]/sessions">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).cohortId);
  const filter = parseTimePage(readQuery(request, sessionQuery));
  const page = await listSessions(db, access, id, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
