import "server-only";
import { createHash } from "node:crypto";
import { and, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { ApiError } from "@/server/http/errors";
import type { Database, Transaction } from "./index";
import { idempotencyRecords, type IdempotencyResult } from "./schema";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type MutationResult = { status: 200 | 201 | 202 | 204; data: IdempotencyResult | null };

interface MutationKey {
  actorKey: string;
  routeKey: string;
  key: string;
  payload: Json;
}

const safeResult = z.object({
  id: z.uuid(),
  status: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/).optional(),
}).strict().nullable();

function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function withIdempotency(
  database: Database,
  input: MutationKey,
  authorize: (transaction: Transaction) => Promise<unknown>,
  mutate: (transaction: Transaction) => Promise<MutationResult>,
): Promise<MutationResult & { replayed: boolean }> {
  const { actorKey, routeKey, key, payload } = input;
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(key)) {
    throw new ApiError("VALIDATION_ERROR", "The idempotency key is invalid.");
  }
  const requestHash = createHash("sha256").update(canonicalJson(payload)).digest("hex");
  const records = idempotencyRecords;
  const matchingKey = and(eq(records.actorKey, actorKey), eq(records.routeKey, routeKey), eq(records.key, key));
  const expiresAt = sql`statement_timestamp() + interval '24 hours'`;

  return database.transaction(async (transaction) => {
    await authorize(transaction);
    const reservation = { requestHash, responseStatus: 204, safeResponse: null, expiresAt };
    const [reserved] = await transaction.insert(records)
      .values({ actorKey, routeKey, key, ...reservation })
      .onConflictDoUpdate({
        target: [records.actorKey, records.routeKey, records.key],
        set: reservation,
        setWhere: lte(records.expiresAt, sql`statement_timestamp()`),
      })
      .returning({ key: records.key });

    if (reserved) {
      const result = await mutate(transaction);
      if ((result.status === 204) !== (result.data === null)) throw new Error("Invalid idempotency result.");
      await transaction.update(records).set({
        responseStatus: result.status,
        safeResponse: safeResult.parse(result.data),
      }).where(matchingKey);
      return { ...result, replayed: false };
    }

    const [stored] = await transaction.select().from(records).where(matchingKey);
    if (!stored) throw new Error("Idempotency record is missing.");
    if (stored.requestHash !== requestHash) {
      throw new ApiError("CONFLICT", "This idempotency key was already used for a different request.");
    }
    return { status: stored.responseStatus as MutationResult["status"], data: stored.safeResponse, replayed: true };
  });
}
