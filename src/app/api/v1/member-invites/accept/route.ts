import { z } from "zod";
import { readJson } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { acceptInvite } from "@/server/modules/members/invites";

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  const { token } = await readJson(request, z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }), 4096);
  return ok(await acceptInvite(db, access, token, requestId));
});
