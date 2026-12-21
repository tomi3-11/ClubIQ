import "server-only";
import { randomUUID } from "node:crypto";
import type { ApiErrorBody, ApiSuccess } from "@/shared/contracts/api";
import { ApiError } from "./errors";

interface RouteContext {
  requestId: string;
}

export function apiRoute<Params = { params: Promise<Record<string, never>> }>(
  handle: (request: Request, context: RouteContext, params: Params) => Response | Promise<Response>,
) {
  return async (request: Request, params: Params): Promise<Response> => {
    const requestId = randomUUID();
    const started = performance.now();
    let response: Response;

    try {
      response = await handle(request, { requestId }, params);
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status >= 500) {
        console.error(JSON.stringify({ event: "api_error", requestId, code: cause instanceof ApiError ? cause.code : "INTERNAL_ERROR" }));
      }
      const error = cause instanceof ApiError
        ? cause
        : new ApiError("INTERNAL_ERROR", "An unexpected error occurred.");
      const body: ApiErrorBody = {
        error: {
          code: error.code,
          message: error.message,
          requestId,
          fieldErrors: error.options.fieldErrors,
        },
      };
      response = Response.json(body, { status: error.status, headers: error.options.headers });
    }

    const headers = new Headers(response.headers);
    headers.set("X-Request-Id", requestId);
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store");
    if (!headers.has("Referrer-Policy")) headers.set("Referrer-Policy", "no-referrer");
    headers.set("X-Content-Type-Options", "nosniff");
    if (headers.get("Content-Type")?.startsWith("application/json")) {
      headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    }
    if (process.env.API_REQUEST_LOGGING === "true") {
      const parts = new URL(request.url).pathname.split("/");
      const group = parts[2] === "auth" ? "auth" : ["admin", "internal", "public"].includes(parts[3])
        ? `${parts[3]}/${parts[4]}` : parts[3];
      console.info(JSON.stringify({
        event: "api_request", requestId, group, method: request.method, status: response.status,
        durationMs: Math.round(performance.now() - started),
      }));
    }

    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}

export function ok<T>(data: T, status: 200 | 201 | 202 = 200, meta?: ApiSuccess<T>["meta"], headers?: HeadersInit) {
  const body: ApiSuccess<T> = { data, meta };
  return Response.json(body, { status, headers });
}
