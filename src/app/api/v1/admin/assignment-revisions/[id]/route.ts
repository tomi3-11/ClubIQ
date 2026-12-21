import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editAssignmentRevision } from "@/server/modules/assignments/input";
import { getAssignmentRevision, updateAssignmentRevision } from "@/server/modules/assignments/service";

export const GET = apiRoute<RouteContext<"/api/v1/admin/assignment-revisions/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getAssignmentRevision(db, access, id));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/assignment-revisions/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, editAssignmentRevision, 800_000);
  return ok(await updateAssignmentRevision(db, access, id, input, requestId));
});
