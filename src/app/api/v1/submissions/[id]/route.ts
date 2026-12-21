import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editSubmission } from "@/server/modules/assignments/input";
import { getSubmission, updateSubmission } from "@/server/modules/assignments/submissions";

export const GET = apiRoute<RouteContext<"/api/v1/submissions/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getSubmission(db, access, id));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/submissions/[id]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await updateSubmission(db, access, id, await readJson(request, editSubmission, 160_000)));
});
