import { readJson, readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newRoadmap, roadmapQuery } from "@/server/modules/curriculum/input";
import { createRoadmap, listRoadmaps } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, roadmapQuery));
  const page = await listRoadmaps(db, access, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  return ok(await createRoadmap(db, access, await readJson(request, newRoadmap), requestId), 201);
});
