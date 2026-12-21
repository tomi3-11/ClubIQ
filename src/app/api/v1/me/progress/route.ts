import { readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { ownProgressQuery } from "@/server/modules/assignments/input";
import { ownProgress } from "@/server/modules/assignments/progress";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const filter = parseTimePage(readQuery(request, ownProgressQuery));
  const page = await ownProgress(db, access, filter.cohortId, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor, applicableAssignments: page.applicableAssignments });
});
