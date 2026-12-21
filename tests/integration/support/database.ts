import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { createAccess } from "@/server/auth/access";
import type { Database } from "@/server/db";
import { applyMigrations } from "@/server/db/migrate";
import * as schema from "@/server/db/schema";

export async function testDatabase() {
  const dsn = process.env.TEST_DATABASE_URL;
  if (!dsn) throw new Error("Set TEST_DATABASE_URL to an isolated PostgreSQL server with CREATEDB access.");
  const name = `clubiq_test_${randomUUID().replaceAll("-", "")}`;
  const control = new Pool({ connectionString: dsn, connectionTimeoutMillis: 5_000 });
  let created = false;
  let pool: Pool | undefined;
  async function close() {
    try {
      await pool?.end();
      if (created) await control.query(`DROP DATABASE "${name}"`);
    } finally {
      await control.end();
    }
  }
  try {
    await control.query(`CREATE DATABASE "${name}"`);
    created = true;
    const url = new URL(dsn);
    url.pathname = `/${name}`;
    await applyMigrations(url.href);
    pool = new Pool({ connectionString: url.href, max: 12 });
    return { db: drizzle(pool, { schema }), close };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function testIdentity(db: Database, email = `${randomUUID()}@example.com`, expired = false) {
  const [user] = await db.insert(schema.users).values({ name: "Test user", email, emailVerified: new Date() }).returning();
  const token = randomUUID();
  await db.insert(schema.sessions).values({
    sessionToken: token, userId: user.id, expires: new Date(Date.now() + (expired ? -1 : 60_000) * 1000),
    authenticatedAt: new Date(),
  });
  return { user, token, access: createAccess(db, token) };
}
