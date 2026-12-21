import "server-only";
import { authConfig } from "@/server/auth/config";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { emailConfig, resendSender } from "@/server/integrations/email/send";
import { deliverInvite } from "@/server/modules/members/invite-mail";
import { inviteJobKind } from "@/server/modules/members/invites";
import type { JobHandlers } from "./drain";

export const jobHandlers: JobHandlers = new Map([
  [inviteJobKind, async (job, signal) => {
    const config = runtimeConfig();
    const email = emailConfig();
    return deliverInvite(getDatabase(config.databaseUrl), job, signal, {
      origin: config.appOrigin, secret: authConfig().secret, limits: email, send: resendSender(email),
    });
  }],
]);
