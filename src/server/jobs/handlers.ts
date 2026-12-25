import "server-only";
import { privateStorage, remoteScanner } from "@/server/integrations/storage/private-blob";
import { cleanupFile, scanFile } from "@/server/modules/files/jobs";
import { fileCleanupJob, fileScanJob } from "@/server/modules/files/service";
import { authConfig } from "@/server/auth/config";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { emailConfig, resendSender } from "@/server/integrations/email/send";
import { decisionJobKind, deliverDecision } from "@/server/modules/admissions/decision-mail";
import { deliverInvite } from "@/server/modules/members/invite-mail";
import { inviteJobKind } from "@/server/modules/members/invites";
import type { JobHandlers } from "./drain";

function transport() {
  const config = runtimeConfig();
  const email = emailConfig();
  return { db: getDatabase(config.databaseUrl), options: { origin: config.appOrigin, limits: email, send: resendSender(email) } };
}

// Manual code review only. Leave evaluation jobs unclaimed even if provider credentials are present.
export const jobHandlers: JobHandlers = new Map([
  [fileScanJob, (job, signal) => scanFile(
    getDatabase(runtimeConfig().databaseUrl), job, signal, privateStorage(process.env.BLOB_READ_WRITE_TOKEN), remoteScanner(),
  )],
  [fileCleanupJob, (job, signal) => cleanupFile(
    getDatabase(runtimeConfig().databaseUrl), job, signal, privateStorage(process.env.BLOB_READ_WRITE_TOKEN),
  )],
  [inviteJobKind, (job, signal) => {
    const { db, options } = transport();
    return deliverInvite(db, job, signal, { ...options, secret: authConfig().secret });
  }],
  [decisionJobKind, (job, signal) => {
    const { db, options } = transport();
    return deliverDecision(db, job, signal, options);
  }],
]);
