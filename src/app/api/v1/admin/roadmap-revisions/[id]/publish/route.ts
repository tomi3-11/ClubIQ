import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { refreshPublicRoadmaps } from "@/server/modules/curriculum/public-cache";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { revisionVersion } from "@/server/modules/curriculum/input";
import { publishRevision } from "@/server/modules/curriculum/roadmaps";

export const POST = apiRoute<RouteContext<"/api/v1/admin/roadmap-revisions/[id]/publish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { version } = await readJson(request, revisionVersion);
  const published = await publishRevision(db, access, id, version, requestId);
  await refreshPublicRoadmaps({ roadmapId: published.roadmapId }, requestId);
  return ok(published);
});
