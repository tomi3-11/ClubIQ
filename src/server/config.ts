import "server-only";
import { z } from "zod";
import { ApiError } from "./http/errors";

const runtimeSchema = z.object({
  APP_URL: z.url().transform((value) => new URL(value)),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  JOBS_SECRET: z.string().min(32).max(512).regex(/^[A-Za-z0-9._~+/=-]+$/),
  VERCEL: z.string().optional(),
}).refine(({ APP_URL: url, VERCEL }) => {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const protocolAllowed = url.protocol === "https:" || (url.protocol === "http:" && local && VERCEL !== "1");
  return protocolAllowed && url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password;
});

export function runtimeConfig(env: Record<string, string | undefined> = process.env) {
  const result = runtimeSchema.safeParse({
    APP_URL: env.APP_URL,
    DATABASE_URL: env.DATABASE_URL,
    JOBS_SECRET: env.JOBS_SECRET || env.CRON_SECRET,
    VERCEL: env.VERCEL,
  });
  if (!result.success) {
    throw new ApiError("UNAVAILABLE", "The service is temporarily unavailable.");
  }
  return {
    appOrigin: result.data.APP_URL.origin,
    databaseUrl: result.data.DATABASE_URL,
    jobsSecret: result.data.JOBS_SECRET,
  };
}
