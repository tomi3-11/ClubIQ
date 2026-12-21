import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newSubmission, submissionQuery } from "@/server/modules/assignments/input";
import { createSubmission, listSubmissions } from "@/server/modules/assignments/submissions";

export const GET = apiRoute<RouteContext<"/api/v1/assignments/[id]/submissions">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, submissionQuery));
  const page = await listSubmissions(db, access, id, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute<RouteContext<"/api/v1/assignments/[id]/submissions">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { data, created } = await createSubmission(db, access, id, await readJson(request, newSubmission), requestId);
  return ok(data, created ? 201 : 200);
});
