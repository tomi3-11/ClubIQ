import { authConfig } from "@/server/auth/config";
import { handleAuth } from "@/server/auth/handler";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { apiRoute } from "@/server/http/route";
import { emailConfig, sendAuthMail, type Mail } from "@/server/integrations/email/send";

export const runtime = "nodejs";

export const GET = apiRoute<RouteContext<"/api/auth/[...nextauth]">>(async (request) => {
  const config = runtimeConfig();
  const db = getDatabase(config.databaseUrl);
  return handleAuth(request, db, config.appOrigin, authConfig(), mailSender(db));
});

export const POST = GET;

function mailSender(db: ReturnType<typeof getDatabase>) {
  if (!process.env.RESEND_API_KEY && !process.env.EMAIL_FROM) return undefined;
  return (mail: Mail, key: string) => sendAuthMail(db, emailConfig(), mail, key);
}
