import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";
import pg from "pg";

const origin = process.env.TEST_APP_URL;
const dsn = process.env.TEST_DATABASE_URL;
assert(origin && dsn, "Set TEST_APP_URL and TEST_DATABASE_URL to the isolated test app and its database.");
const request = (path, init) => fetch(new URL(path, origin), { ...init, signal: AbortSignal.timeout(10_000) });

test("private reports and files deny anonymous access and the installed app can generate a PDF", async () => {
  const db = new pg.Pool({ connectionString: dsn, connectionTimeoutMillis: 5_000 });
  const report = randomUUID();
  const revision = randomUUID();
  const leader = randomUUID();
  const token = randomUUID();
  try {
    await db.query("INSERT INTO users (id, display_name, normalized_email, email_verified_at) VALUES ($1, $2, $3, now())",
      [leader, "PDF fixture leader", `${leader}@example.com`]);
    await db.query("INSERT INTO club_memberships (user_id, changed_by_user_id, role) VALUES ($1, $1, 'LEADER')", [leader]);
    await db.query("INSERT INTO sessions (session_token, user_id, expires_at) VALUES ($1, $2, now() + interval '5 minutes')", [token, leader]);
    await db.query("INSERT INTO reports (id, kind, author_user_id) VALUES ($1, 'GENERAL', $2)", [report, leader]);
    await db.query(`INSERT INTO report_revisions (id, report_id, revision_number, state, title, summary, content_json, authored_by_user_id, published_at)
      VALUES ($1, $2, 1, 'PUBLISHED', 'Résumé', 'A summary', $3, $4, now())`, [revision, report, {
      type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Fixture text." }] }],
    }, leader]);
    await db.query("UPDATE reports SET current_published_revision_id = $1 WHERE id = $2", [revision, report]);
    assert.equal((await request("/api/v1/reports")).status, 401);
    assert.equal((await request(`/api/v1/reports/${report}`)).status, 404);
    assert.equal((await request(`/api/v1/files/${randomUUID()}/download`)).status, 404);
    const response = await request(`/api/v1/admin/reports/${report}/export?format=pdf`, { headers: { cookie: `authjs.session-token=${token}` } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.match(Buffer.from(await response.arrayBuffer()).toString("latin1"), /^%PDF-/);
  } finally {
    await db.query("UPDATE reports SET current_published_revision_id = NULL WHERE id = $1", [report]);
    await db.query("DELETE FROM report_revisions WHERE id = $1", [revision]);
    await db.query("DELETE FROM reports WHERE id = $1", [report]);
    await db.query("DELETE FROM sessions WHERE session_token = $1", [token]);
    await db.query("DELETE FROM club_memberships WHERE user_id = $1", [leader]);
    await db.query("DELETE FROM users WHERE id = $1", [leader]);
    await db.end();
  }
});
