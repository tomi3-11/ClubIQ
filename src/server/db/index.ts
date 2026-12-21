import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

let database: Database | undefined;

export function getDatabase(connectionString: string): Database {
  if (!database) {
    const pool = new Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 10_000,
      query_timeout: 7_000,
      enableChannelBinding: true,
    });
    pool.on("error", () => console.error(JSON.stringify({ event: "db_idle_connection_error" })));
    if (process.env.VERCEL === "1") attachDatabasePool(pool);
    database = drizzle(pool, { schema });
  }
  return database;
}
