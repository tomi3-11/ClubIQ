import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { editContract } from "@/server/modules/partners/input";
import { getContract, updateContract } from "@/server/modules/partners/registry";

export const GET = apiRoute<RouteContext<"/api/v1/admin/contracts/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await getContract(db, access, id, requestId));
});

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/contracts/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await updateContract(db, access, id, await readJson(request, editContract), requestId));
});
