import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { refreshPublicRoadmaps } from "@/server/modules/curriculum/public-cache";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editTrack } from "@/server/modules/curriculum/input";
import { updateTrack } from "@/server/modules/curriculum/roadmaps";

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/tracks/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const track = await updateTrack(db, access, id, await readJson(request, editTrack), requestId);
  await refreshPublicRoadmaps({ trackId: track.id }, requestId);
  return ok(track);
});
