import { z } from "zod";
import { membershipStatus } from "@/server/db/schema";
import { readJson, validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { changeMembership } from "@/server/modules/members/service";

const body = z.strictObject({ status: z.enum(membershipStatus.enumValues), version: z.number().int().positive().max(2_147_483_646) });

export const PATCH = apiRoute<RouteContext<"/api/v1/admin/members/[userId]/status">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const userId = validate(z.uuid(), (await context.params).userId);
  return ok(await changeMembership(db, access, userId, requestId, await readJson(request, body, 4096)));
});
