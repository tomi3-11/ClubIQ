import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

export async function applyMigrations(connectionString: string, migrationsFolder = "./drizzle") {
  const client = new Client({ connectionString, connectionTimeoutMillis: 10_000, enableChannelBinding: true });
  try {
    await client.connect();
    // The migration and lock use the same direct session. Closing it releases the lock.
    await client.query("SELECT pg_advisory_lock(7344328902105638151)");
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
