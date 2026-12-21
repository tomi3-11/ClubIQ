import type { FieldErrors } from "@/shared/contracts/api";

const statuses = {
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  VALIDATION_ERROR: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  UNAVAILABLE: 503,
} as const;

type ErrorCode = keyof typeof statuses;

export class ApiError extends Error {
  readonly status: (typeof statuses)[ErrorCode];

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly options: { fieldErrors?: FieldErrors; headers?: Record<string, string> } = {},
  ) {
    super(message);
    this.status = statuses[code];
  }
}

export const staleRecord = () => new ApiError("CONFLICT", "The record changed. Reload it and try again.");
