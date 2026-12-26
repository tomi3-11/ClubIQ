import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createAccess } from "@/server/auth/access";
import { sessionCookie } from "@/server/auth/config";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { ApiError } from "@/server/http/errors";
import { ownEnrolments } from "@/server/modules/admissions/enrolments";
import { getMe } from "@/server/modules/members/service";

export function signInHref(returnTo: string) {
  return `/sign-in?${new URLSearchParams({ returnTo })}`;
}

export const readAccount = cache(async () => {
  const jar = await cookies();
  const config = runtimeConfig();
  const request = process.env.NODE_ENV === "development" ? { headers: await headers(), cookies: jar } : undefined;
  const token = jar.get(sessionCookie(config.appOrigin, request).name)?.value;
  if (!token) return { state: "anonymous" as const };

  const db = getDatabase(config.databaseUrl);
  const access = createAccess(db, token, process.env.BLOCKED_EMAIL_DOMAINS);
  try {
    return { state: "verified" as const, db, access, me: await getMe(db, access) };
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAUTHENTICATED") return { state: "anonymous" as const };
    if (error instanceof ApiError && error.code === "FORBIDDEN") return { state: "blocked" as const };
    throw error;
  }
});

export async function requireAccount(returnTo: string) {
  const account = await readAccount();
  if (account.state !== "verified") redirect(signInHref(returnTo));
  return account;
}

export type Account = Awaited<ReturnType<typeof requireAccount>>;

type ActiveMembership = NonNullable<Account["me"]["membership"]> & { status: "ACTIVE" };

export function hasActiveMembership(account: Account): account is Account & { me: { membership: ActiveMembership } } {
  return account.me.membership?.status === "ACTIVE";
}

export function portalHome({ membership }: Account["me"]) {
  if (membership && membership.status !== "ACTIVE") return "/account/applications";
  return membership?.role === "LEADER" ? "/admin" : "/app";
}

export async function eligibleEnrolment(account: Account, slug: string) {
  if (!hasActiveMembership(account)) return undefined;
  const { data } = await ownEnrolments(account.db, account.me.user.id, { eligibleOnly: true, cohortSlug: slug, limit: 1 });
  return data[0];
}
