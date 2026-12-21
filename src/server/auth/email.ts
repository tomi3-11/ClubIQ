import { z } from "zod";

const address = z.email().max(254);

// Plain ASCII addresses only. Preserve dot and plus semantics at each provider.
export function canonicalEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  return /^[!-~]+$/.test(email) && address.safeParse(email).success ? email : null;
}

export function personalEmail(input: unknown, configuredDomains = "") {
  const email = canonicalEmail(input);
  if (!email) return null;
  const domain = email.split("@")[1];
  const rules = ["usiu.ac.ke", ...configuredDomains.toLowerCase().split(",").map((rule) => rule.trim()).filter(Boolean)];
  return rules.some((rule) => {
    if (rule.startsWith("=")) return domain === rule.slice(1);
    const suffix = rule.replace(/^\*?\./, "");
    return domain === suffix || domain.endsWith(`.${suffix}`);
  }) ? null : email;
}
