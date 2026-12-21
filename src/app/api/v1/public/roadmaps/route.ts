import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { apiRoute, ok } from "@/server/http/route";
import { roadmapCacheHeaders } from "@/server/modules/curriculum/public-cache";
import { publicRoadmapQuery } from "@/server/modules/curriculum/input";
import { publicRoadmaps } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute(async (request) => {
  const db = getDatabase(runtimeConfig().databaseUrl);
  const filter = parseTimePage(readQuery(request, publicRoadmapQuery));
  const page = await publicRoadmaps(db, filter);
  return ok(page.data, 200, { nextCursor: page.nextCursor }, roadmapCacheHeaders(process.env));
});
