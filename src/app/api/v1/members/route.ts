import { z } from "zod";
import { memberRole, membershipStatus } from "@/server/db/schema";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { readQuery } from "@/server/http/input";
import { pageQuery } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { listMembers } from "@/server/modules/members/service";

const query = z.strictObject({
  ...pageQuery,
  status: z.enum(membershipStatus.enumValues).optional(),
  role: z.enum(memberRole.enumValues).optional(),
  search: z.string().trim().min(1).max(120).optional(),
});

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const params = readQuery(request, query);
  const after = params.cursor ? decodeCursor(params.cursor, z.uuid()) : undefined;
  const page = await listMembers(db, access, { ...params, after });
  return ok(page.data, 200, { nextCursor: page.after ? encodeCursor(page.after) : null });
});
