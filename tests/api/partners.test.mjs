import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";

const origin = process.env.TEST_APP_URL;
assert(origin, "Set TEST_APP_URL to the isolated test app.");
const request = (path) => fetch(new URL(path, origin), { signal: AbortSignal.timeout(10_000) });

test("partner and contract routes require authorization before listing or resolving records", async () => {
  const id = randomUUID();
  for (const path of ["/api/v1/admin/partners", `/api/v1/admin/partners/${id}`, `/api/v1/admin/contracts/${id}/documents`]) {
    const response = await request(path);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});
