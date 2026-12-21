import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { revisionVersion } from "@/server/modules/curriculum/input";
import { publishRevision } from "@/server/modules/curriculum/roadmaps";

export const POST = apiRoute<RouteContext<"/api/v1/admin/roadmap-revisions/[id]/publish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { version } = await readJson(request, revisionVersion);
  return ok(await publishRevision(db, access, id, version, requestId));
});
