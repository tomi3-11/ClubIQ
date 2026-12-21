import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { applicationQuery } from "@/server/modules/admissions/input";
import { browseApplications } from "@/server/modules/admissions/applications";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const { userId } = await access.policy().requireIdentity();
  const page = await browseApplications(db, { userId }, parseTimePage(readQuery(request, applicationQuery)));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});
