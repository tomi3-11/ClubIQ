import "server-only";
import { z } from "zod";
import { canonicalEmail, personalEmail } from "./email";

const githubEmails = z.array(z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }));

export async function githubProfile(token: string | undefined, request = fetch) {
  if (!token) return {};
  const options = {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "ClubIQ" },
    signal: AbortSignal.timeout(5_000),
    redirect: "error" as const,
  };
  const [profile, emails] = await Promise.all([
    request("https://api.github.com/user", options),
    request("https://api.github.com/user/emails", options),
  ]);
  if (!profile.ok) return {};
  const [json, rawEmails] = await Promise.all([profile.json(), emails.ok ? emails.json() : []]);
  const parsed = z.object({ id: z.number().int().positive(), name: z.string().nullish(), login: z.string() }).safeParse(json);
  if (!parsed.success) return {};
  const entries = githubEmails.safeParse(rawEmails);
  const primary = entries.success ? entries.data.filter((entry) => entry.primary) : [];
  return {
    id: parsed.data.id,
    name: parsed.data.name || parsed.data.login,
    email: primary.length === 1 && primary[0].verified ? canonicalEmail(primary[0].email) : null,
    email_verified: primary.length === 1 && primary[0].verified,
  };
}

export function verifiedProviderEmail(provider: string, profile: Record<string, unknown> | undefined, domains?: string) {
  const id = provider === "google" ? profile?.sub : profile?.id;
  const validId = provider === "google" ? typeof id === "string" && id.length > 0 && id.length <= 255
    : provider === "github" && typeof id === "number" && Number.isSafeInteger(id) && id > 0;
  return validId && profile?.email_verified === true ? personalEmail(profile.email, domains) : null;
}
