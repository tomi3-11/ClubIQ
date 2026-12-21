import "server-only";
import { safeAuthRedirect } from "@/server/auth/handler";
import { runtimeConfig } from "@/server/config";

export function authReturnTo(value: string | string[] | undefined) {
  const { appOrigin } = runtimeConfig();
  if (typeof value !== "string" || !value) return "/account";
  const { pathname, search, hash } = new URL(safeAuthRedirect(value, appOrigin));
  if (pathname === "/api/auth/issue") return "/account";
  return pathname + search + hash;
}
