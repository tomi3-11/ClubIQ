import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import * as schema from "../src/server/db/schema";
import { ApiError } from "../src/server/http/errors";
import { bootstrapLeader } from "../src/server/modules/members/service";

nextEnv.loadEnvConfig(process.cwd());
const userId = z.uuid().safeParse(process.argv[2]);
const url = z.url({ protocol: /^postgres(?:ql)?$/ }).safeParse(process.env.DATABASE_URL_UNPOOLED);
if (!userId.success || !url.success || process.argv.length !== 3) {
  console.error("Set DATABASE_URL_UNPOOLED and run npm run db:bootstrap-leader -- <verified-user-uuid>.");
  process.exitCode = 1;
} else {
  const pool = new Pool({ connectionString: url.data, connectionTimeoutMillis: 5_000 });
  try {
    await bootstrapLeader(drizzle(pool, { schema }), userId.data, randomUUID(), process.env.BLOCKED_EMAIL_DOMAINS);
    console.log("Initial ClubIQ leader provisioned.");
  } catch (error) {
    console.error(error instanceof ApiError ? error.message : "Leader bootstrap failed. Check the database and migrations.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
