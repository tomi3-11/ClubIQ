import { after } from "next/server";
import { z } from "zod";
import { authConfig } from "@/server/auth/config";
import { canonicalEmail } from "@/server/auth/email";
import { inviteStatus } from "@/server/db/schema";
import { decodeCursor } from "@/server/http/cursor";
import { readJson, readQuery } from "@/server/http/input";
import { pageQuery, timeCursor } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { dispatchQueuedJob } from "@/server/jobs/drain";
import { jobHandlers } from "@/server/jobs/handlers";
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
  if (created && process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    after(async () => {
      try {
        await dispatchQueuedJob(db, jobHandlers, inviteJobKind, `member-invite-${data.id}`);
      } catch {
        console.error(JSON.stringify({ event: "job_dispatch_error", requestId, kind: inviteJobKind }));
      }
    });
  }
  return ok(data, created ? 201 : 200);
});
