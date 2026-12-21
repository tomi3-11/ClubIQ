import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { ApiError } from "@/server/http/errors";

export function requireScheduler(request: Request, secret: string) {
  const match = /^Bearer ([A-Za-z0-9._~+/=-]{1,512})$/i.exec(request.headers.get("Authorization") ?? "");
  if (!match) throw new ApiError("UNAUTHENTICATED", "Scheduler authentication is required.");

  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(match[1]), digest(secret))) {
    throw new ApiError("UNAUTHENTICATED", "Scheduler authentication is required.");
  }
}
