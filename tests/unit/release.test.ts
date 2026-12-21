import { expect, it } from "vitest";
import { apiRoute, ok } from "@/server/http/route";
import { roadmapCacheHeaders } from "@/server/modules/curriculum/public-cache";

it("defaults to private JSON responses with security headers", async () => {
  const handle = apiRoute(() => ok({ value: 1 }));
  const response = await handle(new Request("https://example.com/api/v1/health"), { params: Promise.resolve({}) });
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
});

it("only sets CDN caching when explicitly enabled on Vercel", () => {
  expect(roadmapCacheHeaders({})).toBeUndefined();
  expect(roadmapCacheHeaders({ PUBLIC_ROADMAP_CDN_CACHE: "true" })).toBeUndefined();
  const flags = { VERCEL: "1", PUBLIC_ROADMAP_CDN_CACHE: "true" };
  expect(roadmapCacheHeaders(flags)).toMatchObject({
    "Vercel-CDN-Cache-Control": "public, max-age=30", "Vercel-Cache-Tag": "clubiq-public-roadmaps",
  });
  expect(roadmapCacheHeaders(flags, { id: "fixture-roadmap", trackId: "fixture-track" })).toMatchObject({
    "Vercel-Cache-Tag": "clubiq-roadmap-fixture-roadmap,clubiq-roadmap-track-fixture-track",
  });
});
