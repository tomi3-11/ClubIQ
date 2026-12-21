import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editPartner } from "@/server/modules/partners/input";
import { getPartner, updatePartner } from "@/server/modules/partners/registry";

export const GET = apiRoute<RouteContext<"/api/v1/admin/partners/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getPartner(db, access, id, requestId));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/partners/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const result = await updatePartner(db, access, id, await readJson(request, editPartner), requestId);
  return ok(result.data, 200, { possibleDuplicate: result.possibleDuplicate });
});
