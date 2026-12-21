import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";

const origin = process.env.TEST_APP_URL;
assert(origin, "Set TEST_APP_URL to the isolated test app.");
const request = (path) => fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) });

test("assignment and submission detail hide missing records and progress requires membership", async () => {
  const id = randomUUID();
  for (const path of [`/api/v1/assignments/${id}`, `/api/v1/submissions/${id}`]) {
    assert.equal((await request(path)).status, 404);
  }
  for (const path of [`/api/v1/cohorts/${id}/assignments`, `/api/v1/me/progress?cohortId=${id}`]) {
    assert.equal((await request(path)).status, 401);
  }
});
