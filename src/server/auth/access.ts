import "server-only";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import type { Database, Transaction } from "@/server/db";
import { clubMemberships, cohortEnrolments, sessions, users } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { createPolicy, type PolicyReader } from "@/server/policy";
import { sessionCookie } from "./config";
import { personalEmail } from "./email";

export function createAccess(db: Database, token: string | undefined, blockedDomains?: string) {
  const matchingSession = (key: string) => and(eq(sessions.sessionToken, key), gt(sessions.expires, sql`statement_timestamp()`));

  async function hasRecentVerification(database: Database | Transaction = db) {
    if (!token) return false;
    const [session] = await database.select({ userId: sessions.userId }).from(sessions).where(and(
      matchingSession(token),
      gt(sessions.authenticatedAt, sql`statement_timestamp() - interval '15 minutes'`),
    ));
    return Boolean(session);
  }

  function policy(database: Database | Transaction, readers?: Omit<PolicyReader, "identity" | "membership">) {
    return createPolicy({
      async enrollment(userId, cohortId) {
        const [row] = await database.select({ status: cohortEnrolments.status }).from(cohortEnrolments)
          .where(and(eq(cohortEnrolments.userId, userId), eq(cohortEnrolments.cohortId, cohortId)));
        return row?.status ?? null;
      },
      ...readers,
      async identity() {
        if (!token || !/^[a-zA-Z0-9-]{1,64}$/.test(token)) return null;
        const [row] = await database.select({ user: users }).from(sessions)
          .innerJoin(users, eq(users.id, sessions.userId)).where(matchingSession(token));
        if (!row) return null;
        const { id, email, emailVerified, disabledAt } = row.user;
        return {
          userId: id,
          verifiedEmail: emailVerified && personalEmail(email, blockedDomains) === email ? email : null,
          disabledAt,
        };
      },
      async membership(userId) {
        const [row] = await database.select().from(clubMemberships).where(eq(clubMemberships.userId, userId));
        return row ?? null;
      },
    });
  }

  async function authorizeWrite(tx: Transaction, level: "identity" | "member" | "leader", recent = false, targetUserId?: string) {
    const reader = policy(tx);
    const authorize = level === "leader" ? reader.requireLeader
      : level === "member" ? reader.requireMember : reader.requireIdentity;
    const identity = await authorize();
    const locked = await tx.select().from(users)
      .where(inArray(users.id, targetUserId ? [identity.userId, targetUserId] : [identity.userId]))
      .orderBy(asc(users.id)).for("no key update");
    const user = locked.find((record) => record.id === identity.userId);
    const target = targetUserId ? locked.find((record) => record.id === targetUserId) : undefined;
    const actor = await authorize();
    if (recent && !await hasRecentVerification(tx)) {
      throw new ApiError("FORBIDDEN", "Verify your personal email with a new sign-in link, then try again.");
    }
    return { ...actor, user: user!, target };
  }

  return { policy: (readers?: Omit<PolicyReader, "identity" | "membership">) => policy(db, readers), authorizeWrite, hasRecentVerification };
}

export type Access = ReturnType<typeof createAccess>;

export function requestAccess(db: Database, request: Request, origin: string) {
  const incoming = new NextRequest(request.url, { headers: request.headers });
  const cookie = sessionCookie(origin, incoming);
  return createAccess(db, incoming.cookies.get(cookie.name)?.value, process.env.BLOCKED_EMAIL_DOMAINS);
}
