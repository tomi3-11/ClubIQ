import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";

const origin = process.env.TEST_APP_URL;
assert(origin, "Set TEST_APP_URL to the isolated test app.");
const request = (path) => fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) });

test("evaluation results and hidden test cases are not public", async () => {
  const id = randomUUID();
  assert.equal((await request(`/api/v1/evaluations/${id}`)).status, 404);
  assert.equal((await request(`/api/v1/admin/assignment-revisions/${id}/test-cases`)).status, 401);
});
