import { z } from "zod";
import { readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { revisionQuery } from "@/server/modules/curriculum/input";
import { getRoadmap } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute<RouteContext<"/api/v1/admin/roadmaps/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getRoadmap(db, access, id, parseTimePage(readQuery(request, revisionQuery))));
});
