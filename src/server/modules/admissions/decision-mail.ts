import "server-only";
import { z } from "zod";
import type { Database } from "@/server/db";
import { deliverEmail, type DeliveryTransport } from "@/server/integrations/email/queued";
import type { JobClaim } from "@/server/jobs/outbox";

export const decisionJobKind = "email.admission_decision";
export const decisionEmailKey = (id: string, version: number) => `admission-decision-${id}-${version}`;
const payloadSchema = z.strictObject({ applicationId: z.uuid(), version: z.number().int().positive(), deliveryId: z.uuid() });

export function deliverDecision(db: Database, job: JobClaim, signal: AbortSignal, options: DeliveryTransport & { origin: string }) {
  const { applicationId, version, deliveryId } = payloadSchema.parse(job.payload);
  return deliverEmail(db, job, signal, options, deliveryId, decisionEmailKey(applicationId, version), async () => ({
    mail: {
      subject: "ClubIQ application update",
      text: `There’s an update to your ClubIQ application. Sign in to view its current status:\n\n${options.origin}/account/applications`,
    },
  }));
}
