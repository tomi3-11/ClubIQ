import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newSession } from "@/server/modules/curriculum/input";
import { createSession } from "@/server/modules/curriculum/sessions";

export const POST = apiRoute<RouteContext<"/api/v1/admin/cohorts/[id]/sessions">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await createSession(db, access, id, await readJson(request, newSession), requestId), 201);
});
