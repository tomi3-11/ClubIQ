import nextEnv from "@next/env";
import { z } from "zod";
import { applyMigrations } from "../src/server/db/migrate";

nextEnv.loadEnvConfig(process.cwd());
const url = z.url({ protocol: /^postgres(?:ql)?$/ }).safeParse(process.env.DATABASE_URL_UNPOOLED);

if (!url.success) {
  console.error("Set DATABASE_URL_UNPOOLED to a direct PostgreSQL connection before migrating.");
  process.exitCode = 1;
} else {
  try {
    await applyMigrations(url.data);
    console.log("ClubIQ migrations applied.");
  } catch {
    console.error("ClubIQ migration failed. Check the direct connection, migration role and database schema.");
    process.exitCode = 1;
  }
}
