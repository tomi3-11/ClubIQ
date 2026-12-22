import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { createAccess } from "@/server/auth/access";
import { authConfig } from "@/server/auth/config";
import { handleAuth } from "@/server/auth/handler";
import type { Database } from "@/server/db";
import { applyMigrations } from "@/server/db/migrate";
import * as s from "@/server/db/schema";
import { MailError, reserveEmail } from "@/server/integrations/email/send";
import { openInviteToken } from "@/server/integrations/email/token";
import { drainJobs } from "@/server/jobs/drain";
import { deliverInvite } from "@/server/modules/members/invite-mail";
import { acceptInvite, inviteJobKind, inviteMember, listInvites, revokeInvite } from "@/server/modules/members/invites";
import { bootstrapLeader, changeMembership, getMe, getMember, listMembers, updateMe } from "@/server/modules/members/service";
import { listAuditEvents } from "@/server/modules/members/audit";

const dbName = `clubiq_identity_${randomUUID().replaceAll("-", "")}`;
const origin = "http://localhost:3000";
const config = authConfig({ AUTH_SECRET: "fixture-auth-secret-that-is-long-enough", AUTH_GITHUB_ID: "fixture", AUTH_GITHUB_SECRET: "fixture-secret",
  AUTH_GOOGLE_ID: "google-fixture", AUTH_GOOGLE_SECRET: "google-fixture-secret" });
let control: Pool;
let pool: Pool | undefined;
let created = false;
let db: Database;
let leader: Awaited<ReturnType<typeof identity>>;

beforeAll(async () => {
  const dsn = process.env.TEST_DATABASE_URL;
  if (!dsn) throw new Error("Set TEST_DATABASE_URL to a test server with CREATEDB access.");
  control = new Pool({ connectionString: dsn, connectionTimeoutMillis: 5000 });
  await control.query(`CREATE DATABASE "${dbName}"`);
  created = true;
  const url = new URL(dsn);
  url.pathname = `/${dbName}`;
  await applyMigrations(url.href);
  pool = new Pool({ connectionString: url.href, max: 12 });
  db = drizzle(pool, { schema: s });
  leader = await identity("leader@example.com");
  await bootstrapLeader(db, leader.user.id, randomUUID());
});

afterAll(async () => {
  await pool?.end();
  try {
    if (created) await control.query(`DROP DATABASE "${dbName}"`);
  } finally {
    await control?.end();
  }
});

afterEach(() => vi.unstubAllGlobals());

async function identity(email: string, recent = true) {
  const [user] = await db.insert(s.users).values({ name: "Fixture", email, emailVerified: new Date() }).returning();
  const token = randomUUID();
  await db.insert(s.sessions).values({
    sessionToken: token, userId: user.id, expires: new Date(Date.now() + 86400_000),
    authenticatedAt: recent ? new Date() : null,
  });
  return { user, token, access: createAccess(db, token) };
}

function cookieHeader(response: Response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

async function authStart(provider: "google" | "github" | "resend", send?: Parameters<typeof handleAuth>[4], email?: string,
  formRedirect = false, callbackUrl = "/me") {
  const csrf = await handleAuth(new Request(origin + "/api/auth/csrf"), db, origin, config, send);
  const { csrfToken } = await csrf.json();
  const body = new URLSearchParams({ csrfToken, callbackUrl });
  if (email) body.set("email", email);
  return handleAuth(new Request(`${origin}/api/auth/signin/${provider}`, {
    method: "POST", headers: {
      cookie: cookieHeader(csrf), origin, ...(formRedirect ? { "X-Auth-Return-Redirect": "1" } : {}),
    }, body,
  }), db, origin, config, send);
}

it("checks magic-link CSRF, provider delivery, one-use expiry, generic responses and send limits", async () => {
  const urls: string[] = [];
  const send = vi.fn(async ({ text }: { text: string }) => { urls.push(text.match(/http:\/\/[^\s]+/)![0]); });
  const unauthenticated = await handleAuth(new Request(origin + "/api/auth/signin/resend", {
    method: "POST", body: new URLSearchParams({ email: "magic@example.com" }),
  }), db, origin, config, send);
  expect(unauthenticated.headers.get("location")).toContain("MissingCSRF");
  expect(send).not.toHaveBeenCalled();

  const first = await authStart("resend", send, " Magic+Personal@Example.COM ", true);
  expect(first.headers.get("location")).toContain("/api/auth/verify-request?");
  expect(await first.json()).toMatchObject({ url: first.headers.get("location") });
  expect(first.headers.get("referrer-policy")).toBe("no-referrer");
  const token = new URL(urls[0]).searchParams.get("token");
  const [stored] = await db.select().from(s.verificationTokens).where(eq(s.verificationTokens.identifier, "magic+personal@example.com"));
  expect(stored.token).not.toBe(token);
  const success = await handleAuth(new Request(urls[0]), db, origin, config, send);
  expect(success.headers.get("location")).toBe(origin + "/me");
  const session = success.headers.getSetCookie().find((cookie) => cookie.startsWith("authjs.session-token="))!;
  expect(session).toMatch(/HttpOnly.*SameSite=Lax/);
  const afterAuth = await db.select().from(s.users).where(eq(s.users.email, "magic+personal@example.com"));
  expect(afterAuth).toHaveLength(1);
  const fresh = await db.select().from(s.sessions).where(eq(s.sessions.userId, afterAuth[0].id));
  expect(fresh[0].authenticatedAt).toBeInstanceOf(Date);
  const replay = await handleAuth(new Request(urls[0]), db, origin, config, send);
  expect(replay.headers.get("location")).toContain("error=Verification");

  const repeat = await authStart("resend", send, "magic+personal@example.com");
  expect(repeat.headers.get("location")).toBe(first.headers.get("location"));
  await db.update(s.verificationTokens).set({ expires: new Date(0) }).where(eq(s.verificationTokens.identifier, "magic+personal@example.com"));
  const expired = await handleAuth(new Request(urls[1]), db, origin, config, send);
  expect(expired.headers.get("location")).toContain("error=Verification");

  await authStart("resend", send, "magic+personal@example.com");
  await expect(authStart("resend", send, "magic+personal@example.com")).rejects.toMatchObject({ status: 429 });
  expect(send).toHaveBeenCalledTimes(3);
  expect((await authStart("resend", send, "u@dept.usiu.ac.ke")).headers.get("location")).toContain("reason=email");
  await expect(authStart("resend", async () => { throw new MailError("EMAIL_UNCERTAIN"); }, "unsent@example.com"))
    .rejects.toMatchObject({ status: 503 });
  expect(await db.select().from(s.verificationTokens).where(eq(s.verificationTokens.identifier, "unsent@example.com"))).toEqual([]);
});

it("refreshes a leader’s email verification and returns to the membership record", async () => {
  const staleToken = randomUUID();
  const member = await identity("reauth-target@example.com");
  await db.insert(s.clubMemberships).values({ userId: member.user.id, changedByUserId: leader.user.id });
  await db.insert(s.sessions).values({ sessionToken: staleToken, userId: leader.user.id, expires: new Date(Date.now() + 60_000) });
  const staleAccess = createAccess(db, staleToken);
  expect(await staleAccess.hasRecentVerification()).toBe(false);
  await expect(changeMembership(db, staleAccess, member.user.id, randomUUID(), { status: "SUSPENDED", version: 1 }))
    .rejects.toMatchObject({ status: 403 });
  let link: string | undefined;
  const send = async ({ text }: { text: string }) => { link = text.match(/http:\/\/[^\s]+/)?.[0]; };
  const returnTo = `/admin/members/${member.user.id}`;
  await authStart("resend", send, leader.user.email, true, returnTo);
  expect(link).toBeDefined();
  const callback = await handleAuth(new Request(link!, { headers: { cookie: `authjs.session-token=${staleToken}` } }), db, origin, config, send);
  expect(callback.headers.get("location")).toBe(origin + returnTo);
  const token = cookieHeader(callback).match(/(?:^|; )authjs\.session-token=([^;]+);?/)?.[1];
  expect(token).toBeDefined();
  const fresh = createAccess(db, token);
  expect(await fresh.hasRecentVerification()).toBe(true);
  await expect(changeMembership(db, fresh, member.user.id, randomUUID(), { status: "SUSPENDED", version: 1 }))
    .resolves.toMatchObject({ status: "SUSPENDED" });
});

it("runs direct GitHub OAuth callbacks with state and PKCE and never links onto another identity", async () => {
  let current = { id: 220, email: "github@example.com", verified: true };
  vi.stubGlobal("fetch", vi.fn(async (input: URL | string, options?: RequestInit) => {
    const url = String(input);
    if (url === "https://github.com/login/oauth/access_token") {
      expect(String(options?.body)).toContain("code_verifier=");
      return Response.json({ access_token: "fixture-access-token", token_type: "bearer" });
    }
    if (url === "https://api.github.com/user") return Response.json({ id: current.id, login: "fixture", email: "public@example.com" });
    if (url === "https://api.github.com/user/emails") return Response.json([{ primary: true, verified: current.verified, email: current.email }]);
    throw new Error("Unexpected provider URL");
  }));
  async function github(extraCookie = "") {
    const start = await authStart("github");
    const authorize = new URL(start.headers.get("location")!);
    expect(authorize.hostname).toBe("github.com");
    expect(authorize.searchParams.get("code_challenge")).toBeTruthy();
    const callback = new URL("/api/auth/callback/github", origin);
    callback.searchParams.set("code", "fixture");
    callback.searchParams.set("state", authorize.searchParams.get("state")!);
    return handleAuth(new Request(callback, { headers: { cookie: `${cookieHeader(start)}; ${extraCookie}` } }), db, origin, config);
  }
  const badState = await handleAuth(new Request(origin + "/api/auth/callback/github?code=fixture&state=unexpected"), db, origin, config);
  expect(badState.headers.get("location")).toContain("error=");
  current.verified = false;
  expect((await github()).headers.get("location")).toContain("reason=email");
  current.verified = true;
  current.email = "p@usiu.ac.ke";
  expect((await github()).headers.get("location")).toContain("reason=email");
  current.email = "github@example.com";
  const applicant = await identity("other-method@example.com");
  const successful = await github(`authjs.session-token=${applicant.token}`);
  expect(successful.headers.get("location")).toBe(origin + "/me");
  const [account] = await db.select().from(s.accounts).where(eq(s.accounts.providerAccountId, "220"));
  expect(account).toMatchObject({ provider: "github", access_token: null, refresh_token: null });
  expect(account.userId).not.toBe(applicant.user.id);
  const [user] = await db.select().from(s.users).where(eq(s.users.id, account.userId));
  expect(user.emailVerified).toBeInstanceOf(Date);
  expect(await db.select().from(s.clubMemberships).where(eq(s.clubMemberships.userId, user.id))).toEqual([]);
  expect((await github()).headers.get("location")).toBe(origin + "/me");
  expect(await db.select().from(s.users).where(eq(s.users.email, current.email))).toHaveLength(1);
  current = { id: 221, email: applicant.user.email, verified: true };
  expect((await github(`authjs.session-token=${applicant.token}`)).headers.get("location")).toContain("reason=method");
  expect(await db.select().from(s.accounts).where(eq(s.accounts.providerAccountId, "221"))).toEqual([]);
  current = { id: 220, email: applicant.user.email, verified: true };
  expect((await github()).headers.get("location")).toContain("reason=email");
});

it("uses the verified Google claim in the live OIDC flow", async () => {
  const issuer = "https://accounts.google.com";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  let nonce: string | null = null;
  let email = "google@example.com";
  let email_verified = false;
  vi.stubGlobal("fetch", vi.fn(async (input: URL | string) => {
    if (String(input) === issuer + "/.well-known/openid-configuration") return Response.json({
      issuer, authorization_endpoint: issuer + "/authorize", token_endpoint: issuer + "/token",
      jwks_uri: issuer + "/jwks", userinfo_endpoint: issuer + "/userinfo", code_challenge_methods_supported: ["S256"],
    });
    if (String(input) === issuer + "/jwks") return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "test-key" }] });
    if (String(input) === issuer + "/token") {
      const now = Math.floor(Date.now() / 1000);
      const jwtPart = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
      const jwt = jwtPart({ alg: "RS256", kid: "test-key" }) + "." + jwtPart({
        iss: issuer, aud: "google-fixture", sub: "google-subject", iat: now, exp: now + 120,
        nonce, email, email_verified, name: "Google Fixture",
      });
      return Response.json({
        id_token: jwt + "." + sign("RSA-SHA256", Buffer.from(jwt), privateKey).toString("base64url"),
        token_type: "Bearer", access_token: "fixture",
      });
    }
    throw new Error("Unexpected provider URL");
  }));
  async function google() {
    const start = await authStart("google");
    const authorize = new URL(start.headers.get("location")!);
    expect(authorize.origin).toBe(issuer);
    nonce = authorize.searchParams.get("nonce");
    expect(nonce).toBeTruthy();
    const callback = new URL("/api/auth/callback/google", origin);
    callback.searchParams.set("code", "fixture");
    callback.searchParams.set("state", authorize.searchParams.get("state")!);
    return handleAuth(new Request(callback, { headers: { cookie: cookieHeader(start) } }), db, origin, config);
  }
  expect((await google()).headers.get("location")).toContain("reason=email");
  email_verified = true;
  email = "google@dept.usiu.ac.ke";
  expect((await google()).headers.get("location")).toContain("reason=email");
  email = "google@example.com";
  expect((await google()).headers.get("location")).toBe(origin + "/me");
  expect((await google()).headers.get("location")).toBe(origin + "/me");
  expect(await db.select().from(s.users).where(eq(s.users.email, email))).toHaveLength(1);
  expect(await db.select().from(s.accounts).where(eq(s.accounts.provider, "google"))).toMatchObject([{ id_token: null, access_token: null }]);
});

it("isolates applicant permissions and protects the profile and member directory", async () => {
  const applicant = await identity("profile@example.com");
  await expect(getMe(db, applicant.access)).resolves.toMatchObject({ membership: null, enrolments: [] });
  await expect(listMembers(db, applicant.access, { limit: 10 })).rejects.toMatchObject({ status: 403 });
  await expect(listAuditEvents(db, applicant.access, { limit: 10 })).rejects.toMatchObject({ status: 403 });
  await expect(applicant.access.policy().requireCohortAccess(randomUUID(), "read")).rejects.toMatchObject({ status: 403 });
  await expect(updateMe(db, applicant.access, { displayName: "Updated", version: 1 }))
    .resolves.toMatchObject({ user: { displayName: "Updated", version: 2 } });
  await expect(updateMe(db, applicant.access, { displayName: "Stale", version: 1 })).rejects.toMatchObject({ status: 409 });
  await db.insert(s.clubMemberships).values({ userId: applicant.user.id, changedByUserId: leader.user.id });
  const view = await getMember(db, applicant.access, leader.user.id);
  expect(Object.keys(view).sort()).toEqual(["avatar", "displayName", "role", "userId"]);
  await expect(changeMembership(db, applicant.access, applicant.user.id, randomUUID(), { role: "LEADER", version: 1 }))
    .rejects.toMatchObject({ status: 403 });
  await expect(getMember(db, leader.access, applicant.user.id)).resolves.toMatchObject({ email: applicant.user.email });
});

async function invite(email: string) {
  const result = await inviteMember(db, leader.access, email, config.secret, randomUUID());
  const [delivery] = await db.select().from(s.emailDeliveries).where(eq(s.emailDeliveries.dedupeKey, `member-invite-${result.data.id}`));
  return { ...result, token: openInviteToken(delivery.encryptedToken!, config.secret, result.data.id), delivery };
}

it("deduplicates invites, verifies the recipient, and rejects replay, expiry and revocation", async () => {
  const recipient = await identity("invite@example.com");
  const other = await identity("mismatch@example.com");
  const results = await Promise.all(Array.from({ length: 5 }, () => invite(recipient.user.email)));
  expect(results.filter((result) => result.created)).toHaveLength(1);
  expect(new Set(results.map((result) => result.delivery.id)).size).toBe(1);
  const [first] = results;
  expect(first.data).not.toHaveProperty("token");
  expect(JSON.stringify(first.delivery)).not.toContain(first.token);
  await expect(acceptInvite(db, other.access, first.token, randomUUID())).rejects.toMatchObject({ status: 404 });
  const claims = await Promise.allSettled(Array.from({ length: 5 }, () => acceptInvite(db, recipient.access, first.token, randomUUID())));
  expect(claims.filter((claim) => claim.status === "fulfilled")).toHaveLength(1);
  expect(claims.filter((claim) => claim.status === "rejected")).toHaveLength(4);
  expect(await db.select().from(s.clubMemberships).where(eq(s.clubMemberships.userId, recipient.user.id))).toHaveLength(1);

  const expiring = await invite(other.user.email);
  await db.update(s.memberInvites).set({ expiresAt: new Date(0) }).where(eq(s.memberInvites.id, expiring.data.id));
  await expect(acceptInvite(db, other.access, expiring.token, randomUUID())).rejects.toMatchObject({ status: 409 });
  const replacement = await invite(other.user.email);
  expect(replacement.data.id).not.toBe(expiring.data.id);
  const page = await listInvites(db, leader.access, { email: other.user.email, limit: 1 });
  expect(page.data.map((row) => row.id)).toEqual([replacement.data.id]);
  expect(page.nextCursor).toBeTruthy();
  await revokeInvite(db, leader.access, replacement.data.id, 1, randomUUID());
  await expect(acceptInvite(db, other.access, replacement.token, randomUUID())).rejects.toMatchObject({ status: 409 });
});

it("enforces recent auth, revokes stale sessions, and serializes changes to active leaders", async () => {
  const student = await identity("suspended@example.com");
  const successor = await identity("successor@example.com");
  const stale = await identity("stale@example.com", false);
  await db.insert(s.clubMemberships).values([
    { userId: student.user.id, changedByUserId: leader.user.id },
    { userId: successor.user.id, changedByUserId: leader.user.id },
    { userId: stale.user.id, changedByUserId: leader.user.id, role: "LEADER" },
  ]);
  await expect(changeMembership(db, stale.access, student.user.id, randomUUID(), { status: "SUSPENDED", version: 1 }))
    .rejects.toMatchObject({ status: 403 });
  await changeMembership(db, leader.access, student.user.id, randomUUID(), { status: "SUSPENDED", version: 1 });
  await expect(student.access.policy().requireMember()).rejects.toMatchObject({ status: 401 });
  const fresh = randomUUID();
  await db.insert(s.sessions).values({ userId: student.user.id, sessionToken: fresh, expires: new Date(Date.now() + 60_000) });
  await expect(createAccess(db, fresh).policy().requireMember()).rejects.toMatchObject({ status: 403 });
  await changeMembership(db, leader.access, student.user.id, randomUUID(), { status: "REMOVED", version: 2 });
  expect(await db.select().from(s.sessions).where(eq(s.sessions.userId, student.user.id))).toEqual([]);

  await changeMembership(db, leader.access, stale.user.id, randomUUID(), { role: "MEMBER", version: 1 });
  await changeMembership(db, leader.access, successor.user.id, randomUUID(), { role: "LEADER", version: 1 });
  const results = await Promise.allSettled([
    changeMembership(db, leader.access, successor.user.id, randomUUID(), { status: "SUSPENDED", version: 2 }),
    changeMembership(db, successor.access, leader.user.id, randomUUID(), { role: "MEMBER", version: 1 }),
  ]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const active = await db.select().from(s.clubMemberships)
    .where(and(eq(s.clubMemberships.role, "LEADER"), eq(s.clubMemberships.status, "ACTIVE")));
  expect(active).toHaveLength(1);
  await expect(bootstrapLeader(db, student.user.id, randomUUID())).rejects.toMatchObject({ status: 409 });
  if (active[0].userId === successor.user.id) leader = successor;
});

it("reserves sign-in budget atomically and retries a logical invitation with the same payload and key", async () => {
  const limits = { day: 4, month: 100, reserve: 2 };
  await db.delete(s.emailUsage);
  const sends = await Promise.allSettled(Array.from({ length: 6 }, () => db.transaction((tx) => reserveEmail(tx, limits, false))));
  expect(sends.filter((result) => result.status === "fulfilled")).toHaveLength(2);
  await db.transaction((tx) => reserveEmail(tx, limits, true));
  await db.transaction((tx) => reserveEmail(tx, limits, true));
  await expect(db.transaction((tx) => reserveEmail(tx, limits, true))).rejects.toMatchObject({ code: "EMAIL_QUOTA" });
  await db.delete(s.emailUsage);

  const recipient = await invite("deliver@example.com");
  const send = vi.fn().mockRejectedValueOnce(new MailError("EMAIL_UNCERTAIN")).mockResolvedValue("provider-message-id");
  const handlers = new Map([[inviteJobKind, (job: Parameters<typeof deliverInvite>[1], signal: AbortSignal) =>
    deliverInvite(db, job, signal, { origin, secret: config.secret, limits, send })]]);
  await drainJobs(db, handlers);
  expect(send).toHaveBeenCalledTimes(1);
  const [first] = await db.select().from(s.emailDeliveries).where(eq(s.emailDeliveries.id, recipient.delivery.id));
  expect(first).toMatchObject({ state: "DEFERRED", lastErrorCode: "EMAIL_UNCERTAIN" });
  await db.update(s.outboxJobs).set({ availableAt: new Date(0) }).where(eq(s.outboxJobs.dedupeKey, recipient.delivery.dedupeKey));
  await drainJobs(db, handlers);
  await drainJobs(db, handlers);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0].slice(0, 2)).toEqual(send.mock.calls[1].slice(0, 2));
  expect(send.mock.calls[0][0].text).toContain(`#token=${recipient.token}`);
  const [finished] = await db.select().from(s.emailDeliveries).where(eq(s.emailDeliveries.id, recipient.delivery.id));
  expect(finished).toMatchObject({ state: "SENT", providerMessageId: "provider-message-id", encryptedToken: null });
});
