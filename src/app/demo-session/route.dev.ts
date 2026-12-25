import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { sessionCookie } from "@/server/auth/config";
import { localDemo } from "@/server/auth/local-demo";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { clubMemberships, sessions, users } from "@/server/db/schema";
import { demoEmail, demoRoles } from "./settings";

// Only registered by Next dev. Never accept a user ID or a destination.
export async function POST(request: NextRequest) {
  const demo = localDemo(request.headers.get("host"));
  if (!demo) return new Response(null, { status: 404 });
  if (request.headers.get("origin") !== demo.origin) return new Response(null, { status: 403 });
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/x-www-form-urlencoded") {
    return new Response(null, { status: 415 });
  }
  const target = (await request.formData()).get("role");
  const role = demoRoles.find(value => value === target);
  if (!role && target !== "off") return new Response(null, { status: 400 });

  const db = getDatabase(runtimeConfig().databaseUrl);
  const prior = request.cookies.get(demo.cookieName)?.value;
  const response = NextResponse.redirect(new URL(role ? "/account?entry=signin" : "/", demo.origin), 303);
  response.headers.set("Cache-Control", "private, no-store");

  const changed = await db.transaction(async tx => {
    if (role) {
      const [person] = await tx.select({ id: users.id, role: clubMemberships.role, status: clubMemberships.status })
        .from(users).leftJoin(clubMemberships, eq(users.id, clubMemberships.userId))
        .where(and(eq(users.email, demoEmail(role)), isNull(users.disabledAt)));
      if (!person || (role === "regular" ? person.role !== null :
        person.status !== "ACTIVE" || person.role !== role.toUpperCase())) return false;

      const token = randomBytes(32).toString("hex");
      const expires = new Date(Date.now() + 8 * 60 * 60 * 1000);
      await tx.insert(sessions).values({ userId: person.id, sessionToken: token, expires });
      response.cookies.set(demo.cookieName, token, { ...sessionCookie(demo.origin).options, expires });
    } else {
      response.cookies.delete(demo.cookieName);
    }
    if (prior) {
      const fixtures = tx.select({ id: users.id }).from(users).where(inArray(users.email, demoRoles.map(demoEmail)));
      await tx.delete(sessions).where(and(eq(sessions.sessionToken, prior), inArray(sessions.userId, fixtures)));
    }
    return true;
  });
  if (!changed) return new Response("This local demo account is unavailable. Check the fixtures with npm run demo:seed.", { status: 409 });
  return response;
}
