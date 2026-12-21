import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editRevision } from "@/server/modules/curriculum/input";
import { getRevision, updateRevision } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute<RouteContext<"/api/v1/admin/roadmap-revisions/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getRevision(db, access, id));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/roadmap-revisions/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, editRevision, 1_048_576);
  return ok(await updateRevision(db, access, id, input, requestId));
});
