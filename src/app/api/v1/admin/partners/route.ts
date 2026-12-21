import { readJson, readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { newPartner, partnerQuery } from "@/server/modules/partners/input";
import { createPartner, listPartners } from "@/server/modules/partners/registry";

export const GET = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, partnerQuery));
  const page = await listPartners(db, access, filter, requestId);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  const result = await createPartner(db, access, await readJson(request, newPartner), requestId);
  return ok(result.data, 201, { possibleDuplicate: result.possibleDuplicate });
});
