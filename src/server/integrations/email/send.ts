import "server-only";
import { Resend } from "resend";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaction } from "@/server/db";
import { emailUsage } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";

const limitsSchema = z.object({
  EMAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(1_000_000).default(100),
  EMAIL_MONTHLY_LIMIT: z.coerce.number().int().min(1).max(30_000_000).default(3000),
  EMAIL_AUTH_RESERVE: z.coerce.number().int().min(0).max(1_000_000).default(20),
}).refine((c) => c.EMAIL_AUTH_RESERVE <= Math.min(c.EMAIL_DAILY_LIMIT, c.EMAIL_MONTHLY_LIMIT));

export function emailConfig(env: Record<string, string | undefined> = process.env) {
  const limits = limitsSchema.safeParse(env);
  if (!limits.success || !env.RESEND_API_KEY?.trim() || !env.EMAIL_FROM?.trim()) {
    throw new ApiError("UNAVAILABLE", "Email delivery is temporarily unavailable.");
  }
  const { EMAIL_DAILY_LIMIT: day, EMAIL_MONTHLY_LIMIT: month, EMAIL_AUTH_RESERVE: reserve } = limits.data;
  return { key: env.RESEND_API_KEY, from: env.EMAIL_FROM, day, month, reserve };
}

type Limits = Pick<ReturnType<typeof emailConfig>, "day" | "month" | "reserve">;

export class MailError extends Error {
  constructor(readonly code: "EMAIL_QUOTA" | "EMAIL_RATE" | "EMAIL_REJECTED" | "EMAIL_UNCERTAIN", readonly retryAt?: Date) {
    super(code);
  }
}

export async function reserveEmail(tx: Transaction, limits: Limits, auth: boolean) {
  const { rows: [clock] } = await tx.execute<{ day: string }>(sql`
    select to_char(statement_timestamp() at time zone 'UTC', 'YYYY-MM-DD') as day
  `);
  const date = clock.day;
  const nextDay = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const nextMonth = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const budgets = [
    { period: date.slice(0, 7), ceiling: limits.month, reset: nextMonth },
    { period: date.slice(0, 10), ceiling: limits.day, reset: nextDay },
  ];
  const nonAuth = auth ? 0 : 1;
  for (const { period, ceiling, reset } of budgets) {
    if (!auth && ceiling <= limits.reserve) throw new MailError("EMAIL_QUOTA", reset);
    const consumed = await tx.insert(emailUsage).values({ period, count: 1, nonAuthCount: nonAuth })
      .onConflictDoUpdate({
        target: emailUsage.period,
        set: { count: sql`${emailUsage.count} + 1`, nonAuthCount: sql`${emailUsage.nonAuthCount} + ${nonAuth}` },
        setWhere: sql`${emailUsage.count} < ${ceiling} and (${auth} or ${emailUsage.nonAuthCount} < ${ceiling - limits.reserve})`,
      }).returning({ period: emailUsage.period });
    if (!consumed.length) throw new MailError("EMAIL_QUOTA", reset);
  }
}

export type Mail = { to: string; subject: string; text: string };
export type MailSender = (mail: Mail, key: string, signal: AbortSignal) => Promise<string>;

export function resendSender(config: Pick<ReturnType<typeof emailConfig>, "key" | "from">): MailSender {
  const client = new Resend(config.key);
  return async (mail, idempotencyKey, signal) => {
    const result = await client.emails.send({ ...mail, from: config.from }, { idempotencyKey, signal })
      .catch(() => { throw new MailError("EMAIL_UNCERTAIN"); });
    if (result.data?.id) return result.data.id;
    const status = result.error?.statusCode;
    if (result.error) {
      const message = result.error.message;
      const reason = /domain .*not verified|verify a domain/i.test(message) ? "sender_domain_unverified"
        : /only send testing emails/i.test(message) ? "test_recipient_restricted" : undefined;
      console.warn(JSON.stringify({ event: "resend_send_failed", status, code: result.error.name, reason }));
    }
    if (status === 429) {
      const seconds = Number(result.headers?.["retry-after"]);
      throw new MailError("EMAIL_RATE", new Date(Date.now() + (seconds > 0 && Number.isFinite(seconds) ? seconds : 60) * 1000));
    }
    if (status && status >= 400 && status < 500 && status !== 408 && status !== 409) {
      throw new MailError("EMAIL_REJECTED");
    }
    throw new MailError("EMAIL_UNCERTAIN");
  };
}

export async function sendAuthMail(db: Database, config: ReturnType<typeof emailConfig>, mail: Mail, key: string) {
  await db.transaction((tx) => reserveEmail(tx, config, true));
  return resendSender(config)(mail, key, AbortSignal.timeout(5_000));
}
