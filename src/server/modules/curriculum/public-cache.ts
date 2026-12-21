import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";

const indexTag = "clubiq-public-roadmaps";
const roadmapTag = (id: string) => `clubiq-roadmap-${id}`;
const trackTag = (id: string) => `clubiq-roadmap-track-${id}`;

function enabled(env: Record<string, string | undefined>) {
  return env.VERCEL === "1" && env.PUBLIC_ROADMAP_CDN_CACHE === "true";
}

export function roadmapCacheHeaders(
  env: Record<string, string | undefined>, detail?: { id: string; trackId: string },
): HeadersInit | undefined {
  if (!enabled(env)) return undefined;
  return {
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Vercel-CDN-Cache-Control": "public, max-age=30",
    "Vercel-Cache-Tag": detail ? `${roadmapTag(detail.id)},${trackTag(detail.trackId)}` : indexTag,
  };
}

export async function refreshPublicRoadmaps(scope: { roadmapId: string } | { trackId: string }, requestId: string) {
  if (!enabled(process.env)) return;
  try {
    const tag = "roadmapId" in scope ? roadmapTag(scope.roadmapId) : trackTag(scope.trackId);
    await dangerouslyDeleteByTag([tag, indexTag]);
  } catch {
    console.error(JSON.stringify({ event: "roadmap_cache_purge_error", requestId }));
  }
}
