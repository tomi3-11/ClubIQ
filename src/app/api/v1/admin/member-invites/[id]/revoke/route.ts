import { z } from "zod";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { revokeInvite } from "@/server/modules/members/invites";

export const POST = apiRoute<RouteContext<"/api/v1/admin/member-invites/[id]/revoke">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const id = validate(z.uuid(), (await context.params).id);
  const { version } = await readJson(request, z.strictObject({ version: z.number().int().positive().max(2_147_483_646) }), 4096);
  return ok(await revokeInvite(db, access, id, version, requestId));
});
