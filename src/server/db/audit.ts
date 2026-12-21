import "server-only";
import type { Transaction } from "./index";
import { auditEvents } from "./schema";

type AuditEvent = Omit<typeof auditEvents.$inferInsert, "id" | "createdAt">;

export async function recordAuditEvent(transaction: Transaction, event: AuditEvent) {
  // Callers must allowlist metadata for each action, including values, before writing.
  await transaction.insert(auditEvents).values(event);
}

export async function recordAuditEvents(transaction: Transaction, events: AuditEvent[]) {
  if (events.length) await transaction.insert(auditEvents).values(events);
}
