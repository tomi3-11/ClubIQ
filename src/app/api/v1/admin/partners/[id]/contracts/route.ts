import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { contractQuery, newContract } from "@/server/modules/partners/input";
import { createContract, listContracts } from "@/server/modules/partners/registry";

export const GET = apiRoute<RouteContext<"/api/v1/admin/partners/[id]/contracts">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, contractQuery));
  const page = await listContracts(db, access, id, filter, requestId);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute<RouteContext<"/api/v1/admin/partners/[id]/contracts">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await createContract(db, access, id, await readJson(request, newContract), requestId), 201);
});
