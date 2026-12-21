import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage, pageQuery } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { listAssignmentRevisions } from "@/server/modules/assignments/service";

export const GET = apiRoute<RouteContext<"/api/v1/admin/assignments/[id]/revisions">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, z.strictObject(pageQuery)));
  const page = await listAssignmentRevisions(db, access, id, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
