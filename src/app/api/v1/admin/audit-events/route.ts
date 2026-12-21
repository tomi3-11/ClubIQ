import { z } from "zod";
import { decodeCursor } from "@/server/http/cursor";
import { readQuery } from "@/server/http/input";
import { pageQuery, timeCursor } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { listAuditEvents } from "@/server/modules/members/audit";

const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const query = z.strictObject({
  ...pageQuery,
  action: z.string().regex(/^[a-z][a-z0-9_.]{0,79}$/).optional(),
  resourceType: z.string().regex(/^[a-z][a-z0-9_.]{0,63}$/).optional(),
  resourceId: z.uuid().optional(),
  from: date.optional(),
  to: date.optional(),
}).refine(({ from, to }) => !from || !to || from < to);

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = readQuery(request, query);
  const page = await listAuditEvents(db, access, { ...filter, after: filter.cursor ? decodeCursor(filter.cursor, timeCursor) : undefined });
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
