import assert from "node:assert/strict";
import { test } from "node:test";
import { URL, URLSearchParams } from "node:url";

const url = process.env.TEST_APP_URL;
const secret = process.env.TEST_JOBS_SECRET;
assert(url && secret, "Set TEST_APP_URL and TEST_JOBS_SECRET to the isolated test application.");
const get = (path, init) => fetch(new URL(path, url), { ...init, signal: AbortSignal.timeout(10_000) });
const drain = "/api/v1/internal/jobs/drain";

test("the root serves a ClubIQ landing page with links to the public catalogues", async () => {
  const response = await get("/");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  const page = await response.text();
  assert.match(page, /<h1[^>]*>[\s\S]*?Build software[\s\S]*?that solves[\s\S]*?real[\s\S]*?problems\.[\s\S]*?<\/h1>/);
  assert.match(page, /href="\/roadmaps"/);
  assert.match(page, /href="#intake-title"/);
  assert.match(page, /No registration required/);
});

test("public catalogue routes render for anonymous visitors", async () => {
  for (const [path, title] of [["/roadmaps", "Roadmaps"], ["/cohorts", "Cohorts"]]) {
    const response = await get(path);
    assert.equal(response.status, 200, path);
    const page = await response.text();
    assert.match(page, new RegExp(`<h1[^>]*>${title}</h1>`));
    assert.doesNotMatch(page, /Listings unavailable/);
  }
});

test("the production server excludes the design gallery", async () => {
  const response = await get("/design-system");
  assert.equal(response.status, 404);
  assert.doesNotMatch(await response.text(), /Example curriculum entries/);
});

test("the production build exposes no local role switcher", async () => {
  const page = await get("/");
  assert.doesNotMatch(await page.text(), /demo-session|Demo mode|clubiq\.example\.test/);
  const response = await get("/demo-session", {
    method: "POST", redirect: "manual", headers: { Origin: new URL(url).origin }, body: new URLSearchParams({ role: "leader" }),
  });
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("set-cookie"), null);
});

test("public liveness sends only status and a request ID", async () => {
  const response = await get("/api/v1/health");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await response.json(), { data: { status: "ok" } });
});

test("the drain rejects missing or incorrect scheduler credentials", async () => {
  for (const headers of [{}, { authorization: "Bearer wrong" }, { cookie: "session=not-a-scheduler-token" }]) {
    const response = await get(drain, { method: "POST", headers });
    assert.equal(response.status, 401);
    const { error } = await response.json();
    assert.equal(error.code, "UNAUTHENTICATED");
    assert.equal(error.requestId, response.headers.get("x-request-id"));
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});

test("the drain only accepts POST and does not dispatch caller-selected payloads", async () => {
  const headers = { authorization: `Bearer ${secret}`, "content-type": "application/json" };
  assert.equal((await get(drain, { headers })).status, 405);
  const response = await get(drain, {
    method: "POST", headers, body: JSON.stringify({ kind: "arbitrary", payload: { id: "external" } }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    data: { claimed: 0, succeeded: 0, retrying: 0, failed: 0, leaseLost: 0 },
  });
  assert.equal((await get("/api/v1/admin/audit-events", { headers })).status, 401);
});
