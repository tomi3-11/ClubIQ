import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { pageQuery, parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { listEvaluations } from "@/server/modules/evaluation/service";

export const GET = apiRoute<RouteContext<"/api/v1/submissions/[id]/evaluations">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const page = await listEvaluations(db, access, id, parseTimePage(readQuery(request, z.strictObject(pageQuery))));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
