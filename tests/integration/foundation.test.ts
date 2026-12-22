import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { recordAuditEvent } from "@/server/db/audit";
import type { Database } from "@/server/db";
import { withIdempotency } from "@/server/db/idempotency";
import { applyMigrations } from "@/server/db/migrate";
import { consumeRateLimit, rateLimitIpKey } from "@/server/db/rate-limit";
import * as schema from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { drainJobs } from "@/server/jobs/drain";
import { claimJob, enqueueJob, expireExhaustedJobs, succeedJob } from "@/server/jobs/outbox";

const dbName = `clubiq_test_${randomUUID().replaceAll("-", "")}`;
let control: Pool | undefined;
let pool: Pool | undefined;
let databaseCreated = false;
let db: Database;

beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to an isolated PostgreSQL server with CREATEDB access.");
  control = new Pool({ connectionString: url, connectionTimeoutMillis: 5_000 });
  await control.query(`CREATE DATABASE "${dbName}"`);
  databaseCreated = true;
  const testUrl = new URL(url);
  testUrl.pathname = `/${dbName}`;
  // Concurrent fresh runs exercise the migration lock. Running again checks replay safety.
  await Promise.all([applyMigrations(testUrl.href), applyMigrations(testUrl.href)]);
  await applyMigrations(testUrl.href);
  pool = new Pool({ connectionString: testUrl.href, max: 12 });
  db = drizzle(pool, { schema });
});

afterAll(async () => {
  await pool?.end();
  try {
    if (databaseCreated) await control?.query(`DROP DATABASE "${dbName}"`);
  } finally {
    await control?.end();
  }
});

it("migrates a fresh database once even when migration commands overlap", async () => {
  const migrations = readMigrationFiles({ migrationsFolder: "./drizzle" });
  const result = await db.execute(sql`SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at`);
  expect(result.rows).toEqual(migrations.map(({ hash }) => ({ hash })));
});

it("enforces the rate limit across simultaneous connections and isolates buckets", async () => {
  const hash = rateLimitIpKey("192.0.2.2", "local-test-rate-key");
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  const limit = { bucketKey: `apply:${hash}`, limit: 3, windowSeconds: 3600 };
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => consumeRateLimit(db, limit)));
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
  for (const result of results) {
    if (result.status === "rejected") {
      expect(result.reason).toMatchObject({
        status: 429, options: { headers: { "Retry-After": expect.stringMatching(/^\d+$/) } },
      });
      expect(Number(result.reason.options.headers["Retry-After"])).toBeGreaterThanOrEqual(1);
    }
  }
  await expect(consumeRateLimit(db, { ...limit, bucketKey: "apply:other" })).resolves.toMatchObject({ remaining: 2 });
});

it("serializes duplicate requests and reauthorizes all replays", async () => {
  const userId = randomUUID();
  await db.insert(schema.users).values({
    id: userId, name: "Fixture", email: "foundation@example.com", emailVerified: new Date(),
  });
  const resourceId = randomUUID();
  const input = { actorKey: userId, routeKey: "test.application.create", key: "first", payload: { x: 1, y: 2 } };
  const authorize = vi.fn(async () => {});
  const mutate = vi.fn(async (tx: Parameters<typeof recordAuditEvent>[0]) => {
    await recordAuditEvent(tx, {
      actorUserId: userId, resourceId, resourceType: "fixture", action: "fixture.create", requestId: randomUUID(),
    });
    return { status: 201 as const, data: { id: resourceId } };
  });
  const results = await Promise.all(Array.from({ length: 8 }, () => withIdempotency(db, input, authorize, mutate)));
  expect(results.filter((result) => !result.replayed)).toHaveLength(1);
  expect(results.every((result) => result.data?.id === resourceId)).toBe(true);
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(authorize).toHaveBeenCalledTimes(8);
  await expect(withIdempotency(db, { ...input, payload: { y: 2, x: 1 } }, authorize, mutate)).resolves.toMatchObject({ replayed: true });
  await expect(withIdempotency(db, { ...input, payload: { x: 3, y: 2 } }, authorize, mutate)).rejects.toMatchObject({ status: 409 });
  await expect(withIdempotency(db, input, async () => { throw new ApiError("FORBIDDEN", "Revoked"); }, mutate))
    .rejects.toMatchObject({ status: 403 });

  const audit = await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.resourceId, resourceId));
  expect(audit).toHaveLength(1);
});

it("rolls back audit, jobs and idempotency reservation when a write fails", async () => {
  const resourceId = randomUUID();
  const input = { actorKey: "fixture-writer", routeKey: "test.create", key: "rollback", payload: null };
  const authorize = async () => {};
  await expect(withIdempotency(db, input, authorize, async (tx) => {
    await recordAuditEvent(tx, {
      resourceId, resourceType: "fixture", action: "fixture.create", requestId: randomUUID(),
    });
    await enqueueJob(tx, { kind: "fixture-rollback", dedupeKey: resourceId, payload: {} });
    throw new Error("rollback");
  })).rejects.toThrow("rollback");

  expect(await db.select().from(schema.auditEvents).where(eq(schema.auditEvents.resourceId, resourceId))).toHaveLength(0);
  expect(await db.select().from(schema.outboxJobs).where(eq(schema.outboxJobs.dedupeKey, resourceId))).toHaveLength(0);
  await expect(withIdempotency(db, input, authorize, async () => ({ status: 201, data: { id: resourceId } })))
    .resolves.toMatchObject({ replayed: false });
  await db.update(schema.idempotencyRecords).set({ expiresAt: new Date(0) })
    .where(eq(schema.idempotencyRecords.key, input.key));
  const nextId = randomUUID();
  await expect(withIdempotency(db, { ...input, payload: "fresh" }, authorize, async () => ({ status: 201, data: { id: nextId } })))
    .resolves.toMatchObject({ replayed: false, data: { id: nextId } });
});

it("deduplicates jobs and rejects late acknowledgements after lease expiry", async () => {
  const input = { kind: "fixture-lease", dedupeKey: "lease-first", payload: {} };
  const ids = await Promise.all(Array.from({ length: 6 }, () => db.transaction((tx) => enqueueJob(tx, input))));
  expect(new Set(ids).size).toBe(1);
  const claims = (await Promise.all(Array.from({ length: 6 }, () => claimJob(db, [input.kind])))).filter((job) => job !== undefined);
  expect(claims).toHaveLength(1);
  const first = claims[0];
  await db.update(schema.outboxJobs).set({ leaseUntil: new Date(0) }).where(eq(schema.outboxJobs.id, first.id));
  expect(await succeedJob(db, first)).toBe(false);
  const second = await claimJob(db, [input.kind]);
  expect(second).toMatchObject({ id: first.id, attempts: 2 });
  expect(second?.leaseToken).not.toBe(first.leaseToken);
  expect(await succeedJob(db, first)).toBe(false);
  expect(await succeedJob(db, second!)).toBe(true);
});

it("retries known handler failures, records terminal failures and preserves unknown jobs", async () => {
  const pending = await db.transaction(async (tx) => ({
    known: await enqueueJob(tx, { kind: "fixture-error", dedupeKey: "handler-failure", payload: {}, maxAttempts: 2 }),
    unknown: await enqueueJob(tx, { kind: "fixture-unknown", dedupeKey: "unknown-job", payload: {} }),
    exhausted: await enqueueJob(tx, { kind: "fixture-lost", dedupeKey: "lost-job", payload: {}, maxAttempts: 1 }),
  }));
  const failure = vi.fn(async () => { throw new Error("private provider failure"); });
  const handlers = new Map([["fixture-error", failure]]);
  expect(await drainJobs(db, handlers)).toMatchObject({ claimed: 1, retrying: 1 });
  expect(await drainJobs(db, handlers)).toMatchObject({ claimed: 0 });
  await db.update(schema.outboxJobs).set({ availableAt: new Date(0) }).where(eq(schema.outboxJobs.id, pending.known));
  expect(await drainJobs(db, handlers)).toMatchObject({ claimed: 1, failed: 1 });
  expect(failure).toHaveBeenCalledTimes(2);

  await claimJob(db, ["fixture-lost"]);
  await db.update(schema.outboxJobs).set({ leaseUntil: new Date(0) }).where(eq(schema.outboxJobs.id, pending.exhausted));
  expect(await expireExhaustedJobs(db)).toBe(1);
  const states = new Map((await db.select().from(schema.outboxJobs)).map((record) => [record.id, record]));
  expect(states.get(pending.known)).toMatchObject({ status: "FAILED", lastErrorCode: "HANDLER_FAILED", leaseToken: null });
  expect(states.get(pending.exhausted)).toMatchObject({ status: "FAILED", lastErrorCode: "LEASE_EXPIRED", leaseToken: null });
  expect(states.get(pending.unknown)).toMatchObject({ status: "PENDING", attempts: 0 });
});

it("uses a bounded drain and completes registered jobs", async () => {
  const handlers = new Map([["fixture-batch", vi.fn(async () => {})]]);
  await db.transaction(async (tx) => {
    for (let index = 0; index < 6; index++) {
      await enqueueJob(tx, { kind: "fixture-batch", dedupeKey: `batch-${index}`, payload: {} });
    }
  });
  expect(await drainJobs(db, handlers)).toMatchObject({ claimed: 5, succeeded: 5 });
  expect(await drainJobs(db, handlers)).toMatchObject({ claimed: 1, succeeded: 1 });
});
