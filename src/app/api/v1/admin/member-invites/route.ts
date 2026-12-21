import { z } from "zod";
import { authConfig } from "@/server/auth/config";
import { canonicalEmail } from "@/server/auth/email";
import { inviteStatus } from "@/server/db/schema";
import { decodeCursor } from "@/server/http/cursor";
import { readJson, readQuery } from "@/server/http/input";
import { pageQuery, timeCursor } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { dispatchMailAfterResponse } from "@/server/jobs/immediate";
import { inviteJobKind, inviteMember, listInvites } from "@/server/modules/members/invites";

const address = z.string().max(300).transform(canonicalEmail).pipe(z.email());
const query = z.strictObject({
  ...pageQuery, status: z.enum(inviteStatus.enumValues).optional(), email: address.optional(),
});

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = readQuery(request, query);
  const result = await listInvites(db, access, { ...filter, after: filter.cursor ? decodeCursor(filter.cursor, timeCursor) : undefined });
  return ok(result.data, 200, { nextCursor: result.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  const { email } = await readJson(request, z.strictObject({ email: address }), 4096);
  const { data, created } = await inviteMember(db, access, email, authConfig().secret, requestId);
  if (created) dispatchMailAfterResponse(db, inviteJobKind, `member-invite-${data.id}`, requestId);
  return ok(data, created ? 201 : 200);
});
