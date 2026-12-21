import "server-only";
import { sql } from "drizzle-orm";
import type { Database } from "@/server/db";
import { idempotencyRecords, rateLimitWindows, sessions, verificationTokens } from "@/server/db/schema";

export async function clearExpiredOperationalData(db: Database) {
  const tables = [
    [sessions, sessions.expires],
    [verificationTokens, verificationTokens.expires],
    [idempotencyRecords, idempotencyRecords.expiresAt],
    [rateLimitWindows, rateLimitWindows.expiresAt],
  ] as const;
  await Promise.all(tables.map(async ([table, expiry]) => db.execute(sql`
    with expired as (
      select ctid from ${table} where ${expiry} <= statement_timestamp()
      order by ${expiry} limit 100 for update skip locked
    )
    delete from ${table} as target using expired where target.ctid = expired.ctid
  `)));
}
