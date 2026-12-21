import "server-only";
import { z } from "zod";
import { ApiError } from "./errors";

export function validate<Schema extends z.ZodType>(schema: Schema, value: unknown): z.output<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  const fieldErrors: Record<string, string[]> = Object.create(null);
  for (const issue of result.error.issues) {
    const field = issue.path.join(".") || "_";
    (fieldErrors[field] ??= []).push(issue.code === "unrecognized_keys" ? "Unexpected field." : "Invalid value.");
  }
  throw new ApiError("VALIDATION_ERROR", "The request contains invalid fields.", { fieldErrors });
}

export async function readJson<Schema extends z.ZodType>(request: Request, schema: Schema, maxBytes = 65_536) {
  const mediaType = request.headers.get("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (mediaType !== "application/json" || !request.body) {
    throw new ApiError("BAD_REQUEST", "A JSON request body is required.");
  }

  const tooLarge = new ApiError("PAYLOAD_TOO_LARGE", "The request body exceeds the size limit.");
  if (Number(request.headers.get("Content-Length")) > maxBytes) throw tooLarge;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let json = "";
  let parsed: unknown;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw tooLarge;
      }
      json += decoder.decode(chunk.value, { stream: true });
    }
    parsed = JSON.parse(json + decoder.decode());
  } catch (cause) {
    if (cause === tooLarge) throw tooLarge;
    throw new ApiError("BAD_REQUEST", "The request body contains malformed JSON.");
  } finally {
    reader.releaseLock();
  }
  return validate(schema, parsed);
}

export function readQuery<Schema extends z.ZodType>(request: Request, schema: Schema): z.output<Schema> {
  const url = new URL(request.url);
  if (url.search.length > 2048) throw new ApiError("BAD_REQUEST", "The query exceeds the size limit.");

  const values: Record<string, string> = Object.create(null);
  for (const [key, value] of url.searchParams) {
    if (key in values) throw new ApiError("BAD_REQUEST", "A query parameter was repeated.");
    values[key] = value;
  }
  return validate(schema, values);
}

export function assertSameOrigin(request: Request, origin: string) {
  if (request.headers.get("Origin") !== origin) {
    throw new ApiError("FORBIDDEN", "The request origin is invalid.");
  }
}

export function searchPattern(term: string) {
  return `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
