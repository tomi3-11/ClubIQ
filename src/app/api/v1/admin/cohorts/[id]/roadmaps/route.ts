import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage, pageQuery } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { attachRoadmap } from "@/server/modules/curriculum/input";
import { attach, listPinned } from "@/server/modules/curriculum/sessions";

export const GET = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/roadmaps">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, z.strictObject(pageQuery)));
  const page = await listPinned(db, access, id, filter, true);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/roadmaps">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, attachRoadmap, 524_288);
  return ok(await attach(db, access, id, input, requestId), 201);
});
