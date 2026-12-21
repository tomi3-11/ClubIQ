import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { refreshPublicRoadmaps } from "@/server/modules/curriculum/public-cache";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { revisionVersion } from "@/server/modules/curriculum/input";
import { unpublishRoadmap } from "@/server/modules/curriculum/roadmaps";

export const POST = apiRoute<RouteContext<"/api/v1/admin/roadmaps/[id]/unpublish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { version } = await readJson(request, revisionVersion);
  const roadmap = await unpublishRoadmap(db, access, id, version, requestId);
  await refreshPublicRoadmaps({ roadmapId: roadmap.id }, requestId);
  return ok(roadmap);
});
