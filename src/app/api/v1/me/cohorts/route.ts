import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { z } from "zod";
import { readQuery } from "@/server/http/input";
import { pageQuery, parseTimePage } from "@/server/http/pagination";
import { ownEnrolments } from "@/server/modules/admissions/enrolments";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const { userId } = await access.policy().requireMember();
  const page = await ownEnrolments(db, userId, parseTimePage(readQuery(request, z.strictObject(pageQuery))));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
