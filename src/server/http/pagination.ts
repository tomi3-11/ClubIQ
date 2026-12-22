import "server-only";
import { sql, type SQLWrapper } from "drizzle-orm";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "./cursor";

export const pageQuery = {
  limit: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(1).max(100)).default(25),
  cursor: z.string().min(1).max(512).optional(),
};
export const timeCursor = z.strictObject({
  time: z.iso.datetime({ precision: 6 }),
  id: z.uuid(),
});

export function cursorTime(column: SQLWrapper) {
  return sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
}

export function timePage<Row extends { cursorTime: string; id: string }>(rows: Row[], limit: number) {
  const last = rows[limit - 1];
  return {
    page: rows.slice(0, limit),
    nextCursor: rows.length > limit ? encodeCursor({ time: last.cursorTime, id: last.id }) : null,
  };
}

export function beforeCursor(column: SQLWrapper, id: SQLWrapper, cursor?: z.infer<typeof timeCursor>) {
  return cursor ? sql`(${column}, ${id}) < (${cursor.time}::timestamptz, ${cursor.id}::uuid)` : undefined;
}

export function afterCursor(column: SQLWrapper, id: SQLWrapper, cursor?: z.infer<typeof timeCursor>) {
  return cursor ? sql`(${column}, ${id}) > (${cursor.time}::timestamptz, ${cursor.id}::uuid)` : undefined;
}

export function parseTimePage<T extends { cursor?: string; limit: number }>(filter: T) {
  const { cursor, ...params } = filter;
  return { ...params, after: cursor ? decodeCursor(cursor, timeCursor) : undefined };
}
