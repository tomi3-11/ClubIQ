"use client";

import type { ApiErrorBody } from "@/shared/contracts/api";
import { signInError } from "./messages";

export type SignInMethod = "resend" | "google" | "github";

export async function authPost(method: SignInMethod | "signout", callbackUrl: string, email?: string) {
  const csrf = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (!csrf.ok) throw new Error("Sign-in is temporarily unavailable. Try again.");
  const { csrfToken } = await csrf.json() as { csrfToken?: string };
  if (!csrfToken) throw new Error("Your request expired. Try again.");

  const body = new URLSearchParams({ csrfToken, callbackUrl });
  if (email) body.set("email", email);
  const response = await fetch(method === "signout" ? "/api/auth/signout" : `/api/auth/signin/${method}`, {
    method: "POST", body, headers: { "X-Auth-Return-Redirect": "1" }, redirect: "error",
  });
  const payload = await response.json() as { url?: string } & Partial<ApiErrorBody>;

  if (response.status === 429) {
    const retryAfter = Number(response.headers.get("Retry-After"));
    const delay = retryAfter > 0 ? ` in about ${Math.ceil(retryAfter / 60)} minute(s)` : " later";
    throw new Error(`Too many requests. Try again${delay}.`);
  }
  if (!response.ok || !payload.url) throw new Error(payload.error?.message ?? "The request failed. Try again.");

  const url = new URL(payload.url, window.location.origin);
  if (url.origin === window.location.origin) {
    const error = signInError(url.searchParams.get("reason") ?? undefined, url.searchParams.get("error") ?? undefined);
    if (error) throw new Error(error);
    if (method === "resend" && url.pathname === "/api/auth/verify-request") {
      return `/auth/check-email?${new URLSearchParams({ returnTo: callbackUrl })}`;
    }
    if (method === "signout" && url.pathname + url.search + url.hash === callbackUrl) return callbackUrl;
  }
  if (method === "google" && url.origin === "https://accounts.google.com") return url.href;
  if (method === "github" && url.origin === "https://github.com") return url.href;
  throw new Error("The request could not be completed. Try again.");
}
