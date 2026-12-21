import "server-only";
import { z } from "zod";
import { ApiError } from "./errors";

export function encodeCursor<T>(value: T): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export function decodeCursor<Schema extends z.ZodType>(cursor: string, schema: Schema): z.output<Schema> {
  try {
    if (cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error();
    const bytes = Buffer.from(cursor, "base64url");
    if (bytes.toString("base64url") !== cursor) throw new Error();
    return schema.parse(JSON.parse(bytes.toString("utf8")));
  } catch {
    throw new ApiError("VALIDATION_ERROR", "The pagination cursor is invalid.");
  }
}
