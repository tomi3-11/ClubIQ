import "server-only";
import { requestAccess } from "@/server/auth/access";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { assertSameOrigin } from "./input";

export function privateRequest(request: Request) {
  const config = runtimeConfig();
  if (!["GET", "HEAD"].includes(request.method)) assertSameOrigin(request, config.appOrigin);
  const db = getDatabase(config.databaseUrl);
  return { db, access: requestAccess(db, request, config.appOrigin) };
}
