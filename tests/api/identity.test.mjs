import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { URL } from "node:url";
import { test } from "node:test";
import pg from "pg";

const app = process.env.TEST_APP_URL;
const dsn = process.env.TEST_DATABASE_URL;
assert(app && dsn, "Set TEST_APP_URL and TEST_DATABASE_URL to the isolated test app and its database.");
const request = (path, init) => fetch(new URL(path, app), { ...init, signal: AbortSignal.timeout(10_000) });

test("an applicant session reaches /me but cannot reach member or leader APIs", async () => {
  const db = new pg.Pool({ connectionString: dsn, connectionTimeoutMillis: 5_000 });
  const userId = randomUUID();
  const token = randomUUID();
  const email = `api-${userId}@example.com`;
  const headers = { cookie: `authjs.session-token=${token}` };
  try {
    await db.query("INSERT INTO users (id, display_name, normalized_email, email_verified_at) VALUES ($1, $2, $3, now())",
      [userId, "API Fixture", email]);
    await db.query("INSERT INTO sessions (session_token, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [token, userId]);
    const who = await request("/api/v1/me", { headers });
    assert.equal(who.status, 200);
    assert.equal(who.headers.get("cache-control"), "private, no-store");
    assert.deepEqual((await who.json()).data.user, { id: userId, displayName: "API Fixture", email, version: 1 });
    const auth = await request("/api/auth/session", { headers });
    assert.equal(auth.status, 200);
    assert.equal((await auth.json()).user.email, email);
    for (const path of ["/api/v1/members", `/api/v1/members/${userId}`, "/api/v1/admin/audit-events", "/api/v1/admin/member-invites"]) {
      assert.equal((await request(path, { headers })).status, 403, path);
    }
    const body = JSON.stringify({ displayName: "Renamed", version: 1 });
    assert.equal((await request("/api/v1/me", {
      method: "PATCH", headers: { ...headers, origin: "https://other.example", "content-type": "application/json" }, body,
    })).status, 403);
    await db.query("DELETE FROM sessions WHERE session_token = $1", [token]);
    assert.equal((await request("/api/v1/me", { headers })).status, 401);
  } finally {
    await db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    await db.query("DELETE FROM users WHERE id = $1", [userId]);
    await db.end();
  }
});
