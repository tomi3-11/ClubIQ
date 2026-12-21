import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { deleteFile, getFile } from "@/server/modules/files/service";

export const GET = apiRoute<RouteContext<"/api/v1/files/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getFile(db, access, validate(z.uuid(), (await context.params).id), requestId));
});

export const DELETE = apiRoute<RouteContext<"/api/v1/files/[id]">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  await deleteFile(db, access, validate(z.uuid(), (await context.params).id), requestId);
  return new Response(null, { status: 204 });
});
