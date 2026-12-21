import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { directEnrolment, enrolmentQuery } from "@/server/modules/admissions/input";
import { directEnrol, listEnrolments } from "@/server/modules/admissions/enrolments";

export const GET = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/enrolments">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, enrolmentQuery));
  const page = await listEnrolments(db, access, validate(z.uuid(), (await context.params).id), filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/enrolments">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await directEnrol(db, access, validate(z.uuid(), (await context.params).id), await readJson(request, directEnrolment), requestId), 201);
});
