import { z } from "zod";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { getMember } from "@/server/modules/members/service";

export const GET = apiRoute<RouteContext<"/api/v1/members/[userId]">>(async (request, _, context) => {
  const { db, access } = privateRequest(request);
  return ok(await getMember(db, access, validate(z.uuid(), (await context.params).userId)));
});
