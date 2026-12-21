import { readJson, readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newTrack, trackQuery } from "@/server/modules/curriculum/input";
import { createTrack, listTracks } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, trackQuery));
  const page = await listTracks(db, access, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  return ok(await createTrack(db, access, await readJson(request, newTrack), requestId), 201);
});
