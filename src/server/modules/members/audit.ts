import "server-only";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Access } from "@/server/auth/access";
import type { Database } from "@/server/db";
import { auditEvents } from "@/server/db/schema";
import { cursorTime, timeCursor, timePage } from "@/server/http/pagination";

export async function listAuditEvents(db: Database, access: Access, filter: {
  limit: number; after?: z.infer<typeof timeCursor>; action?: string; resourceType?: string;
  resourceId?: string; from?: Date; to?: Date;
}) {
  await access.policy().requireLeader();
  const t = auditEvents;
  const rows = await db.select({ id: t.id, cursorTime: cursorTime(t.createdAt), event: t }).from(t)
    .where(and(
      filter.action ? eq(t.action, filter.action) : undefined,
      filter.resourceType ? eq(t.resourceType, filter.resourceType) : undefined,
      filter.resourceId ? eq(t.resourceId, filter.resourceId) : undefined,
      filter.from ? gte(t.createdAt, filter.from) : undefined,
      filter.to ? lt(t.createdAt, filter.to) : undefined,
      filter.after ? sql`(${t.createdAt}, ${t.id}) < (${filter.after.time}::timestamptz, ${filter.after.id}::uuid)` : undefined,
    )).orderBy(desc(t.createdAt), desc(t.id)).limit(filter.limit + 1);
  const { page, nextCursor } = timePage(rows, filter.limit);
  return {
    data: page.map(({ event }) => ({
      id: event.id, actorUserId: event.actorUserId, action: event.action, resourceType: event.resourceType,
      resourceId: event.resourceId, requestId: event.requestId, safeMetadata: event.safeMetadata,
      createdAt: event.createdAt.toISOString(),
    })),
    nextCursor,
  };
}
