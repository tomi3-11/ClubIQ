import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { readSuite, replaceSuite, testSuite } from "@/server/modules/evaluation/test-cases";

export const GET = apiRoute<RouteContext<"/api/v1/admin/assignment-revisions/[id]/test-cases">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await readSuite(db, access, validate(z.uuid(), (await context.params).id), requestId));
});

export const PUT = apiRoute<RouteContext<"/api/v1/admin/assignment-revisions/[id]/test-cases">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await replaceSuite(db, access, id, await readJson(request, testSuite, 1_000_000), requestId));
});
