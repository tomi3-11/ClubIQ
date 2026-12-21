import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db";
import { memberInvites } from "@/server/db/schema";
import { deliverEmail, type DeliveryTransport } from "@/server/integrations/email/queued";
import { openInviteToken } from "@/server/integrations/email/token";
import type { JobClaim } from "@/server/jobs/outbox";

const payloadSchema = z.strictObject({ inviteId: z.uuid(), deliveryId: z.uuid() });

export function deliverInvite(db: Database, job: JobClaim, signal: AbortSignal, options: DeliveryTransport & { origin: string; secret: string }) {
  const { inviteId, deliveryId } = payloadSchema.parse(job.payload);
  return deliverEmail(db, job, signal, options, deliveryId, `member-invite-${inviteId}`, async (delivery, now) => {
    const [invite] = await db.select().from(memberInvites).where(eq(memberInvites.id, inviteId));
    if (!invite || invite.status !== "PENDING" || invite.expiresAt <= now || !delivery.encryptedToken) {
      return { error: "INVITE_CLOSED" };
    }
    let token: string;
    try {
      token = openInviteToken(delivery.encryptedToken, options.secret, inviteId);
    } catch {
      return { error: "DELIVERY_SECRET_INVALID" };
    }
    const link = `${options.origin}/invite/accept#token=${token}`;
    return {
      expiresAt: invite.expiresAt,
      mail: { subject: "You’re invited to join ClubIQ",
        text: `Sign in to ClubIQ with this personal email address to accept your invitation:\n\n${link}\n\nThe invitation expires after seven days.` },
    };
  });
}
