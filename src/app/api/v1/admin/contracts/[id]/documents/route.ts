import { z } from "zod";
import { readJson, readQuery, validate } from "@/server/http/input";
import { parseTimePage, pageQuery } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { attachDocument } from "@/server/modules/partners/input";
import { appendDocument, documentVersions } from "@/server/modules/partners/registry";

export const GET = apiRoute<RouteContext<"/api/v1/admin/contracts/[id]/documents">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const filter = parseTimePage(readQuery(request, z.strictObject(pageQuery)));
  const page = await documentVersions(db, access, id, filter, requestId);
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute<RouteContext<"/api/v1/admin/contracts/[id]/documents">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  return ok(await appendDocument(db, access, id, await readJson(request, attachDocument), requestId), 201);
});
