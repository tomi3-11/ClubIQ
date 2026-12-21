import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { URL } from "node:url";
import pg from "pg";

const origin = process.env.TEST_APP_URL;
const dsn = process.env.TEST_DATABASE_URL;
assert(origin && dsn, "Set TEST_APP_URL and TEST_DATABASE_URL to the isolated test app and its database.");
const fetchRoute = (path, init) => fetch(new URL(path, origin), { ...init, signal: AbortSignal.timeout(10_000) });

test("the cohort routes expose only public registration data and require sign-in to apply", async () => {
  const db = new pg.Pool({ connectionString: dsn, connectionTimeoutMillis: 5_000 });
  const semester = randomUUID();
  const published = randomUUID();
  const draft = randomUUID();
  try {
    await db.query("INSERT INTO semesters (id, name, slug, start_date, end_date) VALUES ($1, 'Fixture', $2, current_date, current_date)", [semester, `test-${semester}`]);
    for (const [id, lifecycle] of [[published, "UPCOMING"], [draft, "DRAFT"]]) {
      await db.query(`INSERT INTO cohorts
        (id, semester_id, name, slug, public_description, lifecycle, published_at, registration_enabled,
         registration_opens_at, registration_closes_at, starts_at, ends_at, capacity)
        VALUES ($1, $2, 'Fixture', $3, 'Public description', $4::cohort_lifecycle,
          case when $4::cohort_lifecycle = 'DRAFT' then null else now() end, true,
          now() - interval '1 hour', now() + interval '1 hour', now(), now() + interval '1 day', 2)`,
      [id, semester, `test-${id}`, lifecycle]);
    }
    const response = await fetchRoute(`/api/v1/public/cohorts/test-${published}`);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.registrationOpen, true);
    assert.equal(data.description, "Public description");
    for (const field of ["capacity", "counts", "version", "semesterId"]) assert.equal(Object.hasOwn(data, field), false);
    assert.equal((await fetchRoute(`/api/v1/public/cohorts/test-${draft}`)).status, 404);
    assert.equal((await fetchRoute("/api/v1/admin/cohorts")).status, 401);
    const body = JSON.stringify({
      fullName: "Student Fixture", programmeOfStudy: "Computer Science", motivation: "I want to learn and work with my peers.",
      privacyNoticeVersion: "example", personalEmailConfirmed: true,
    });
    const configuredOrigin = `http://localhost:${new URL(origin).port || 3000}`;
    const anonymous = await fetchRoute(`/api/v1/cohorts/${published}/applications`, {
      method: "POST", headers: { origin: configuredOrigin, "content-type": "application/json" }, body,
    });
    assert.equal(anonymous.status, 401);
  } finally {
    await db.query("DELETE FROM cohorts WHERE id = ANY($1::uuid[])", [[draft, published]]);
    await db.query("DELETE FROM semesters WHERE id = $1", [semester]);
    await db.end();
  }
});
