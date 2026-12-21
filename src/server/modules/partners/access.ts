import "server-only";
import { eq } from "drizzle-orm";
import type { Access } from "@/server/auth/access";
import type { Database, Transaction } from "@/server/db";
import { recordAuditEvent } from "@/server/db/audit";
import { contracts, partners } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";

export const missingPartner = () => new ApiError("NOT_FOUND", "The partner was not found.");
export const missingContract = () => new ApiError("NOT_FOUND", "The contract was not found.");

export async function lockPartner(tx: Transaction, id: string) {
  const [row] = await tx.select().from(partners).where(eq(partners.id, id)).for("no key update");
  if (!row) throw missingPartner();
  return row;
}

export async function lockContract(tx: Transaction, id: string) {
  const [row] = await tx.select().from(contracts).where(eq(contracts.id, id)).for("no key update");
  if (!row) throw missingContract();
  return row;
}

export async function auditPartnerAccess(
  db: Database, access: Access, action: string, resourceType: "partner" | "contract" | "file" | "partner_registry",
  resourceId: string, requestId: string, contractId?: string,
) {
  await db.transaction(async (tx) => {
    const actor = await access.authorizeWrite(tx, "leader");
    await recordAuditEvent(tx, {
      actorUserId: actor.userId, action, resourceType, resourceId, requestId,
      safeMetadata: contractId ? { contractId } : undefined,
    });
  });
}
