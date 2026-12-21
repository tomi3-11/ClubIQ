import "server-only";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import type { Adapter, AdapterAccount } from "@auth/core/adapters";
import { and, eq, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/server/db";
import { accounts, sessions, users, verificationTokens } from "@/server/db/schema";
import { personalEmail } from "./email";

type OAuthAccount = Pick<AdapterAccount, "type" | "provider" | "providerAccountId">;

export function authAdapter(db: Database, flow: {
  oauth?: OAuthAccount;
  emailProof?: string;
  blockedDomains?: string;
}): Adapter {
  const adapter = DrizzleAdapter(db, {
    usersTable: users, accountsTable: accounts, sessionsTable: sessions, verificationTokensTable: verificationTokens,
  });

  return {
    ...adapter,
    async createUser(data) {
      const email = personalEmail(data.email, flow.blockedDomains);
      if (!email || (!flow.oauth && flow.emailProof !== email)) throw new Error("Verified email required.");
      return db.transaction(async (tx) => {
        const name = data.name?.trim().replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, 100) || "ClubIQ user";
        const [user] = await tx.insert(users).values({ name, email, emailVerified: sql`statement_timestamp()` })
          .returning();
        // Create the verified OAuth identity and its provider record atomically.
        if (flow.oauth) await tx.insert(accounts).values({ ...flow.oauth, userId: user.id });
        return user;
      });
    },
    async linkAccount(data) {
      const [linked] = await db.select().from(accounts).where(and(
        eq(accounts.provider, data.provider), eq(accounts.providerAccountId, data.providerAccountId),
      ));
      if (!linked || linked.userId !== data.userId) throw new Error("Provider linking is disabled.");
    },
    async createSession(data) {
      return db.transaction(async (tx) => {
        const user = await lockUser(tx, data.userId);
        if (!user || user.disabledAt || personalEmail(user.email, flow.blockedDomains) !== user.email) {
          throw new Error("Verified identity required.");
        }
        const [session] = await tx.insert(sessions).values({
          ...data,
          authenticatedAt: flow.emailProof === user.email ? sql`statement_timestamp()` : null,
        }).returning();
        return session;
      });
    },
    async getSessionAndUser(token) {
      const result = await adapter.getSessionAndUser!(token);
      if (!result || !result.user.emailVerified || personalEmail(result.user.email, flow.blockedDomains) !== result.user.email
          || ("disabledAt" in result.user && result.user.disabledAt)) return null;
      return result;
    },
  };
}

export async function lockUser(tx: Transaction, id: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, id)).for("no key update");
  return user;
}
