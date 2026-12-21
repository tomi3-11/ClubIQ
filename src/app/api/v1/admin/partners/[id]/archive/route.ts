import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { archive } from "@/server/modules/partners/input";
import { updatePartner } from "@/server/modules/partners/registry";

export const POST = apiRoute<RouteContext<"/api/v1/admin/partners/[id]/archive">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok((await updatePartner(db, access, id, await readJson(request, archive), requestId, true)).data);
});
