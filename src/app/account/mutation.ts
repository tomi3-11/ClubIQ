"use client";

import type { ApiErrorBody, ApiSuccess } from "@/shared/contracts/api";
import { privateAccessDeniedEvent } from "@/shared/api-request";

export async function accountMutation<T>(path: string, body: object, method: "POST" | "PATCH", key?: string) {
  try {
    const headers = new Headers({ "Content-Type": "application/json" });
    if (key) headers.set("Idempotency-Key", key);
    const response = await fetch(path, { method, headers, body: JSON.stringify(body), redirect: "error" });
    if (!response.ok) {
      if ([401, 403, 404].includes(response.status)) window.dispatchEvent(new Event(privateAccessDeniedEvent));
      const { error } = await response.json() as ApiErrorBody;
      return { error };
    }
    const { data } = await response.json() as ApiSuccess<T>;
    return { data };
  } catch {
    return { error: {
      code: "UNAVAILABLE", message: "The request could not be confirmed. Try again.",
    } satisfies Omit<ApiErrorBody["error"], "requestId"> };
  }
}
