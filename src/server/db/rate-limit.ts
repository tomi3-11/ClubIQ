import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { sql } from "drizzle-orm";
import { ApiError } from "@/server/http/errors";
import type { Database, Transaction } from "./index";
import { rateLimitWindows } from "./schema";

export function rateLimitIpKey(ip: string, secret: string) {
  if (!isIP(ip)) throw new Error("Expected a trusted, normalized IP address.");
  return createHmac("sha256", secret).update("clubiq:rate-limit:ip:").update(ip).digest("hex");
}

export async function consumeRateLimit(
  database: Database | Transaction,
  { bucketKey, limit, windowSeconds, cost = 1 }: { bucketKey: string; limit: number; windowSeconds: number; cost?: number },
) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2_147_483_647 ||
      !Number.isSafeInteger(cost) || cost < 1 || cost > 2_147_483_647 ||
      !Number.isSafeInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 31 * 86_400) {
    throw new Error("Invalid rate limit configuration.");
  }

  const table = rateLimitWindows;
  const { rows: [state] } = await database.execute<{ count: number | null; retryAfter: number }>(sql`
    WITH bucket AS (
      SELECT date_bin(make_interval(secs => ${windowSeconds}), statement_timestamp(), timestamptz '1970-01-01') AS start_at
    ), consumed AS (
      INSERT INTO ${table} (bucket_key, window_start, count, expires_at)
      SELECT ${bucketKey}, start_at, ${cost}, start_at + make_interval(secs => ${windowSeconds}) FROM bucket WHERE ${cost}::int <= ${limit}::int
      ON CONFLICT (bucket_key, window_start) DO UPDATE SET count = ${table.count} + ${cost}
      WHERE ${table.count} <= ${limit}::int - ${cost}::int
      RETURNING count
    )
    SELECT consumed.count, greatest(1, ceil(extract(epoch FROM (
      start_at + make_interval(secs => ${windowSeconds}) - statement_timestamp()
    ))))::int AS "retryAfter"
    FROM bucket LEFT JOIN consumed ON true
  `);

  if (state.count === null) {
    throw new ApiError("RATE_LIMITED", "Too many requests. Try again later.", { headers: { "Retry-After": String(state.retryAfter) } });
  }
  return { remaining: limit - state.count, retryAfter: state.retryAfter };
}
