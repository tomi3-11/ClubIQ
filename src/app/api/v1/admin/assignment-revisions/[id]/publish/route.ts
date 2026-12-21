import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { version } from "@/server/modules/admissions/input";
import { availableTests } from "@/server/modules/evaluation/test-cases";
import { publishAssignment } from "@/server/modules/assignments/service";

export const POST = apiRoute<RouteContext<"/api/v1/admin/assignment-revisions/[id]/publish">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const input = await readJson(request, z.strictObject({ version }));
  return ok(await publishAssignment(db, access, id, input.version, requestId, availableTests));
});
