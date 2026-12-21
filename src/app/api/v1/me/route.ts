import { z } from "zod";
import { readJson } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { getMe, updateMe } from "@/server/modules/members/service";

const editProfile = z.strictObject({
  displayName: z.string().trim().min(2).max(100).refine((name) => !/[\p{Cc}\p{Cf}]/u.test(name)),
  version: z.number().int().positive().max(2_147_483_646),
});

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  return ok(await getMe(db, access));
});

export const PATCH = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  return ok(await updateMe(db, access, await readJson(request, editProfile, 4096)));
});
