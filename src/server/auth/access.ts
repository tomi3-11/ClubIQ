import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import type { Database, Transaction } from "@/server/db";
import { clubMemberships, sessions, users } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { createPolicy, type PolicyReader } from "@/server/policy";
import { lockUser } from "./adapter";
import { sessionCookie } from "./config";
import { personalEmail } from "./email";

export function createAccess(db: Database, token: string | undefined, blockedDomains?: string) {
  const matchingSession = (key: string) => and(eq(sessions.sessionToken, key), gt(sessions.expires, sql`statement_timestamp()`));

  function policy(database: Database | Transaction, readers?: Omit<PolicyReader, "identity" | "membership">) {
    return createPolicy({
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

  async function authorizeWrite(tx: Transaction, level: "identity" | "member" | "leader", recent = false) {
    const reader = policy(tx);
    const identity = await reader.requireIdentity();
    const user = await lockUser(tx, identity.userId);
    const actor = await (level === "leader" ? reader.requireLeader()
      : level === "member" ? reader.requireMember() : reader.requireIdentity());
    if (recent) {
      const [session] = await tx.select({ userId: sessions.userId }).from(sessions).where(and(
        matchingSession(token!),
        gt(sessions.authenticatedAt, sql`statement_timestamp() - interval '15 minutes'`),
      ));
      if (!session) throw new ApiError("FORBIDDEN", "Verify your personal email with a new sign-in link, then try again.");
    }
    return { ...actor, user: user! };
  }

  return { policy: (readers?: Omit<PolicyReader, "identity" | "membership">) => policy(db, readers), authorizeWrite };
}

export type Access = ReturnType<typeof createAccess>;

export function requestAccess(db: Database, request: Request, origin: string) {
  const cookie = sessionCookie(origin);
  return createAccess(db, new NextRequest(request.url, { headers: request.headers }).cookies.get(cookie.name)?.value,
    process.env.BLOCKED_EMAIL_DOMAINS);
}
