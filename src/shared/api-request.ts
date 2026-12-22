"use client";

import type { ApiErrorBody, ApiSuccess } from "@/shared/contracts/api";

export const privateAccessDeniedEvent = "clubiq:private-access-denied";

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) { super(message); }
}

export function apiErrorMessage(error: unknown) {
  return error instanceof ApiRequestError ? error.message : "The request could not be confirmed. Try again.";
}

export async function apiRequest<T>(path: string, options: {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: object; key?: string; signal?: AbortSignal;
  onMeta?: (meta: ApiSuccess<T>["meta"]) => void;
} = {}): Promise<T> {
  const headers = new Headers();
  if (options.body) headers.set("Content-Type", "application/json");
  if (options.key) headers.set("Idempotency-Key", options.key);
  const response = await fetch(`/api/v1${path}`, {
    method: options.method, headers, body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal, cache: "no-store", redirect: "error",
  });
  if (response.status === 204) return undefined as T;
  if (!response.ok) {
    if ([401, 403, 404].includes(response.status)) {
      window.dispatchEvent(new Event(privateAccessDeniedEvent));
    }
    const body = await response.json().catch(() => null) as ApiErrorBody | null;
    const retryAfter = Number(response.headers.get("Retry-After"));
    const wait = retryAfter > 0 ? ` Try again in about ${Math.ceil(retryAfter)} seconds.` : "";
    const error = body?.error;
    const firstFieldError = Object.values(error?.fieldErrors ?? {})[0]?.[0];
    throw new ApiRequestError(
      `${firstFieldError || error?.message || "The request could not be completed."}${wait}`, response.status, retryAfter || undefined,
    );
  }
  const result = (await response.json()) as ApiSuccess<T>;
  options.onMeta?.(result.meta);
  return result.data;
}
