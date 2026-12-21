import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { validate } from "@/server/http/input";
import { apiRoute, ok } from "@/server/http/route";
import { slug } from "@/server/modules/admissions/input";
import { roadmapCacheHeaders } from "@/server/modules/curriculum/public-cache";
import { publicRoadmap } from "@/server/modules/curriculum/roadmaps";

export const GET = apiRoute<RouteContext<"/api/v1/public/roadmaps/[slug]">>(async (request, _, context) => {
  const db = getDatabase(runtimeConfig().databaseUrl);
  const key = validate(slug, (await context.params).slug);
  const item = await publicRoadmap(db, key);
  return ok(item, 200, undefined, roadmapCacheHeaders(process.env, { id: item.id, trackId: item.track.id }));
});
