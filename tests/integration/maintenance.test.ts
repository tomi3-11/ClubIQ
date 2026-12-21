import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { clearExpiredOperationalData } from "@/server/db/maintenance";
import { rateLimitWindows, sessions, users, verificationTokens } from "@/server/db/schema";
import { testDatabase, testIdentity } from "./support/database";

let database: Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async () => { database = await testDatabase(); });
afterAll(async () => database?.close());

it("removes expired operational rows in bounded batches and keeps current credentials and users", async () => {
  const { db } = database;
  const expired = await testIdentity(db, "expired@example.com", true);
  const current = await testIdentity(db, "current@example.com");
  await db.insert(verificationTokens).values([
    { identifier: expired.user.email, token: "old-fixture", expires: new Date(0) },
    { identifier: current.user.email, token: "new-fixture", expires: new Date(Date.now() + 60_000) },
  ]);
  await db.insert(rateLimitWindows).values(Array.from({ length: 105 }, (_, i) => ({
    bucketKey: `fixture-${i}`, windowStart: new Date(0), expiresAt: new Date(1000), count: 1,
  })));
  await clearExpiredOperationalData(db);
  expect(await db.select().from(rateLimitWindows)).toHaveLength(5);
  expect(await db.select().from(sessions).where(eq(sessions.sessionToken, expired.token))).toEqual([]);
  expect(await db.select().from(sessions).where(eq(sessions.sessionToken, current.token))).toHaveLength(1);
  expect(await db.select().from(verificationTokens)).toMatchObject([{ token: "new-fixture" }]);
  expect(await db.select().from(users)).toHaveLength(2);
  await clearExpiredOperationalData(db);
  expect(await db.select().from(rateLimitWindows)).toEqual([]);
});
