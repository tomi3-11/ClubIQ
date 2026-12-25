import "server-only";
import { createHash, createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest } from "next/server";
import { Auth, type AuthConfig } from "@auth/core";
import type { TokenSet } from "@auth/core/types";
import type { Adapter, AdapterAccount } from "@auth/core/adapters";
import Google from "@auth/core/providers/google";
import GitHub from "@auth/core/providers/github";
import Resend from "@auth/core/providers/resend";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/server/db";
import { consumeRateLimit, rateLimitIpKey } from "@/server/db/rate-limit";
import { verificationTokens } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";
import { MailError, type Mail } from "@/server/integrations/email/send";
import { authConfig, sessionCookie } from "./config";
import { canonicalEmail, personalEmail } from "./email";
import { authAdapter } from "./adapter";
import { githubProfile, verifiedProviderEmail } from "./providers";

const issues: Record<string, string> = {
  email: "Use a verified personal email address. University email addresses are blocked.",
  method: "Sign in with the method you originally used, or verify your personal email with an email link.",
  disabled: "This identity is disabled. Contact a club leader.",
};
const issuePath = "/api/auth/issue";
const fallback = "/";
const returnPath = /^(?:\/|\/me|\/roadmaps(?:\/[a-z0-9-]+)?|\/cohorts(?:\/[a-z0-9-]+)?|\/register\/[a-z0-9-]+|\/invite\/accept|\/account(?:\/profile|\/applications(?:\/[a-fA-F0-9-]{36})?)?|\/admin|\/api\/auth\/issue)$/;
const workspaceReturnPath = /^\/app(?:\/cohorts\/[a-fA-F0-9-]{36}\/(?:roadmap|sessions|assignments|progress)|\/(?:sessions|submissions)\/[a-fA-F0-9-]{36}|\/assignments\/[a-fA-F0-9-]{36}(?:\/work\/[a-fA-F0-9-]{36})?|\/(?:reports|members)(?:\/[a-fA-F0-9-]{36})?)?$/;
const adminReturnPath = /^\/admin(?:\/(?:semesters|attendance)|\/members(?:\/invites|\/[a-fA-F0-9-]{36})?|\/cohorts(?:\/new|\/[a-fA-F0-9-]{36}(?:\/(?:enrolments|progress|roadmaps|sessions\/new))?)?|\/applications(?:\/[a-fA-F0-9-]{36})?|\/sessions(?:\/[a-fA-F0-9-]{36}(?:\/(?:attendance|assignments\/new))?)?|\/(?:roadmaps|reports)(?:\/new|\/[a-fA-F0-9-]{36}(?:\/revisions\/[a-fA-F0-9-]{36})?)?)?$/;
const adminWorkReturnPath = /^\/admin\/(?:assignments(?:\/[a-fA-F0-9-]{36}(?:\/(?:submissions|revisions\/[a-fA-F0-9-]{36}(?:\/tests)?))?)?|submissions\/[a-fA-F0-9-]{36})$/;
const adminRegistryReturnPath = /^\/admin\/(?:partners(?:\/[a-fA-F0-9-]{36})?|contracts\/[a-fA-F0-9-]{36}|audit)$/;

export function safeAuthRedirect(url: string, baseUrl: string) {
  if (url.includes("\\") || url.startsWith("//") || /[\p{Cc}\s]/u.test(url)) return baseUrl + fallback;
  try {
    const target = new URL(url, baseUrl);
    if (target.origin !== baseUrl || target.username || target.password ||
      !(returnPath.test(target.pathname) || workspaceReturnPath.test(target.pathname) || adminReturnPath.test(target.pathname) ||
        adminWorkReturnPath.test(target.pathname) || adminRegistryReturnPath.test(target.pathname))) return baseUrl + fallback;
    if (target.pathname === "/invite/accept") return target.origin + target.pathname;
    return target.href;
  } catch {
    return baseUrl + fallback;
  }
}

type AuthMailSender = (mail: Mail, key: string) => Promise<unknown>;

export async function handleAuth(request: Request, db: Database, origin: string, config: ReturnType<typeof authConfig>, send?: AuthMailSender) {
  const url = new URL(request.url);
  const path = url.pathname;
  const headers = new Headers(request.headers);
  const demoRequest = process.env.NODE_ENV === "development" && (path === "/api/auth/signout" || path === "/api/auth/session")
    ? new NextRequest(request.url, { headers }) : undefined;
  const cookie = sessionCookie(origin, demoRequest);
  if (/^\/api\/auth\/callback\/(google|github)$/.test(path)) {
    // OAuth callbacks always start a new session. Never let Auth.js link to an
    // identity based on a session cookie already in this browser.
    const remaining = (headers.get("cookie") ?? "").split(";").filter((entry) => {
      const name = entry.trim().split("=")[0];
      return name !== cookie.name && !name.startsWith(`${cookie.name}.`);
    });
    headers.set("cookie", remaining.join(";"));
  }

  if (request.method === "POST") {
    const originHeader = headers.get("origin");
    if (originHeader && originHeader !== origin) throw new ApiError("FORBIDDEN", "The request origin is invalid.");
  }
  if (path === issuePath && request.method === "GET") {
    const reason = url.searchParams.get("reason") ?? "";
    if (headers.get("accept")?.includes("text/html")) {
      const query = new URLSearchParams({ reason: Object.hasOwn(issues, reason) ? reason : "email" });
      return new Response(null, { status: 303, headers: {
        Location: `${origin}/auth/error?${query}`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
      } });
    }
    return Response.json({ error: { code: "SIGN_IN_REJECTED", message: Object.hasOwn(issues, reason) ? issues[reason] : issues.email } },
      { status: 403, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  }

  const flow: Parameters<typeof authAdapter>[1] = { blockedDomains: config.blockedDomains };
  const adapter: Adapter = authAdapter(db, flow);
  let mail: { to: string; url: string; hash: string } | undefined;
  let skipDelivery = false;
  const auth: AuthConfig = {
    secret: config.secret,
    basePath: "/api/auth",
    trustHost: true, // The request URL below always uses APP_URL.
    useSecureCookies: cookie.options.secure,
    cookies: { sessionToken: cookie },
    adapter,
    pages: { signIn: "/sign-in", error: "/auth/error" },
    session: { strategy: "database", maxAge: config.sessionSeconds, updateAge: config.sessionSeconds },
    logger: {
      error(error) { console.error(JSON.stringify({ event: "auth_error", code: error.name })); },
      warn(code) { console.warn(JSON.stringify({ event: "auth_warning", code })); },
      debug() {},
    },
    providers: [
      ...(config.google ? [Google({
        ...config.google,
        checks: ["pkce", "state", "nonce"],
        allowDangerousEmailAccountLinking: false,
        profile(profile) { return { id: profile.sub, name: profile.name, email: canonicalEmail(profile.email) }; },
      })] : []),
      ...(config.github ? [GitHub({
        ...config.github,
        checks: ["pkce", "state"],
        allowDangerousEmailAccountLinking: false,
        userinfo: {
          url: "https://api.github.com/user",
          request: ({ tokens }: { tokens: TokenSet }) => githubProfile(tokens.access_token),
        },
        profile(profile) { return { id: String(profile.id), name: profile.name, email: canonicalEmail(profile.email) }; },
      })] : []),
      ...(send ? [Resend({
        from: "ClubIQ",
        maxAge: 900,
        normalizeIdentifier(value) { return canonicalEmail(value) ?? ""; },
        async sendVerificationRequest({ identifier, url, token }) {
          // Auth.js stores its hashed one-use token before the route sends the email.
          mail = { to: identifier, url, hash: createHash("sha256").update(token + config.secret).digest("hex") };
        },
      })] : []),
    ],
    callbacks: {
      redirect: ({ url }) => safeAuthRedirect(url, origin),
      async signIn({ account, profile, user, email }) {
        if (!account) return false;
        const oauth = account.provider === "google" || account.provider === "github";
        const address = oauth ? verifiedProviderEmail(account.provider, profile, config.blockedDomains)
          : personalEmail(user.email, config.blockedDomains);
        if (!address) return `${issuePath}?reason=email`;
        if (email?.verificationRequest) {
          skipDelivery = "disabledAt" in user && Boolean(user.disabledAt);
          return true;
        }
        if ("disabledAt" in user && user.disabledAt) return `${issuePath}?reason=disabled`;
        if (!oauth) {
          flow.emailProof = address;
          return true;
        }

        const providerAccount: Pick<AdapterAccount, "type" | "provider" | "providerAccountId"> = {
          type: account.provider === "google" ? "oidc" : "oauth", provider: account.provider, providerAccountId: account.providerAccountId,
        };
        const linked = await adapter.getUserByAccount!(providerAccount);
        if (linked) return linked.email === address && Boolean(linked.emailVerified) ? true : `${issuePath}?reason=email`;
        if (await adapter.getUserByEmail!(address)) return `${issuePath}?reason=method`;
        flow.oauth = providerAccount;
        return true;
      },
    },
  };

  const canonicalRequest = new Request(origin + path + url.search, {
    method: request.method,
    headers,
    body: request.body,
    duplex: "half",
  } as RequestInit);
  const result = await Auth(canonicalRequest, auth);
  const responseHeaders = new Headers(result.headers);
  responseHeaders.set("Cache-Control", "private, no-store");
  responseHeaders.set("Referrer-Policy", "no-referrer");
  const location = responseHeaders.get("Location");
  if (mail && location?.startsWith(`${origin}/api/auth/verify-request?`)) {
    const { to, url: link, hash } = mail;
    try {
      const forwarded = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")?.trim() : undefined;
      const ip = forwarded && isIP(forwarded) ? forwarded : "127.0.0.1";
      const addressKey = createHmac("sha256", config.secret).update("auth:email:").update(to).digest("hex");
      await consumeRateLimit(db, { bucketKey: `auth:ip:${rateLimitIpKey(ip, config.secret)}`, limit: config.ipLimit, windowSeconds: 3600 });
      await consumeRateLimit(db, { bucketKey: `auth:email:${addressKey}`, limit: config.addressLimit, windowSeconds: 3600 });
      if (!skipDelivery) await send!({ to, subject: "Sign in to ClubIQ", text: `Open this one-use link within 15 minutes to sign in:\n\n${link}` }, `signin-${hash}`);
    } catch (error) {
      await db.delete(verificationTokens).where(and(eq(verificationTokens.identifier, to), eq(verificationTokens.token, hash)));
      if (error instanceof MailError && error.retryAt) {
        const seconds = Math.max(1, Math.ceil((error.retryAt.getTime() - Date.now()) / 1000));
        throw new ApiError("RATE_LIMITED", "Too many requests. Try again later.", { headers: { "Retry-After": String(seconds) } });
      }
      if (error instanceof ApiError) throw error;
      throw new ApiError("UNAVAILABLE", "Sign-in email could not be sent. Try again later.");
    }
  }
  return new Response(result.body, { status: result.status, headers: responseHeaders });
}
