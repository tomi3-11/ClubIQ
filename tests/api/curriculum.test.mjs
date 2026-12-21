import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";

const origin = process.env.TEST_APP_URL;
assert(origin, "Set TEST_APP_URL to the isolated test app.");
const request = (path) => fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) });

test("public roadmap reads and private curriculum routes use the expected access and response contracts", async () => {
  const projection = await request("/api/v1/public/roadmaps?track=leetcode&limit=5");
  assert.equal(projection.status, 200);
  const { data, meta } = await projection.json();
  assert(Array.isArray(data));
  assert(meta.nextCursor === null || typeof meta.nextCursor === "string");
  assert.equal((await request("/api/v1/public/roadmaps/missing-fixture-roadmap")).status, 404);
  assert.equal((await request("/api/v1/admin/tracks")).status, 401);
  assert.equal((await request(`/api/v1/cohorts/${randomUUID()}/roadmaps`)).status, 401);
  assert.equal((await request(`/api/v1/sessions/${randomUUID()}`)).status, 404);
});
