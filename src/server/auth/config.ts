import "server-only";
import { z } from "zod";
import { ApiError } from "@/server/http/errors";

const optional = z.preprocess((value) => value === "" ? undefined : value, z.string().trim().min(1).optional());
const configSchema = z.object({
  AUTH_SECRET: z.string().min(32),
  AUTH_GOOGLE_ID: optional,
  AUTH_GOOGLE_SECRET: optional,
  AUTH_GITHUB_ID: optional,
  AUTH_GITHUB_SECRET: optional,
  AUTH_SESSION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  AUTH_EMAIL_HOURLY_LIMIT: z.coerce.number().int().min(1).max(100).default(3),
  AUTH_IP_HOURLY_LIMIT: z.coerce.number().int().min(1).max(1000).default(10),
}).refine((config) => Boolean(config.AUTH_GOOGLE_ID) === Boolean(config.AUTH_GOOGLE_SECRET)
  && Boolean(config.AUTH_GITHUB_ID) === Boolean(config.AUTH_GITHUB_SECRET));

export function authConfig(env: Record<string, string | undefined> = process.env) {
  const result = configSchema.safeParse(env);
  if (!result.success) throw new ApiError("UNAVAILABLE", "Sign-in is temporarily unavailable.");
  const c = result.data;
  return {
    secret: c.AUTH_SECRET,
    google: c.AUTH_GOOGLE_ID && c.AUTH_GOOGLE_SECRET
      ? { clientId: c.AUTH_GOOGLE_ID, clientSecret: c.AUTH_GOOGLE_SECRET } : undefined,
    github: c.AUTH_GITHUB_ID && c.AUTH_GITHUB_SECRET
      ? { clientId: c.AUTH_GITHUB_ID, clientSecret: c.AUTH_GITHUB_SECRET } : undefined,
    sessionSeconds: c.AUTH_SESSION_DAYS * 86_400,
    addressLimit: c.AUTH_EMAIL_HOURLY_LIMIT,
    ipLimit: c.AUTH_IP_HOURLY_LIMIT,
    blockedDomains: env.BLOCKED_EMAIL_DOMAINS,
  };
}

export function sessionCookie(origin: string) {
  const secure = new URL(origin).protocol === "https:";
  return {
    name: secure ? "__Secure-authjs.session-token" : "authjs.session-token",
    options: { httpOnly: true, secure, sameSite: "lax" as const, path: "/" },
  };
}
