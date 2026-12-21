import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runtimeConfig } from "@/server/config";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { assertSameOrigin, readJson, readQuery } from "@/server/http/input";
import { apiRoute, ok } from "@/server/http/route";
import { requireScheduler } from "@/server/policy/system";
import { paginationQuery } from "@/shared/contracts/api";

const origin = "https://club.example";
const headers = { "Content-Type": "application/json" };
const bodySchema = z.strictObject({ name: z.string().min(1) });
const context = { params: Promise.resolve({}) };
const secret = "local-test-scheduler-key-not-used-in-production";

afterEach(() => vi.restoreAllMocks());

describe("API contracts", () => {
  it("returns an envelope, a server-generated request ID, and a private response", async () => {
    const api = apiRoute(() => ok({ id: "example" }, 201));
    const response = await api(new Request(origin, { headers: { "X-Request-Id": "spoofed" } }), context);
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Request-Id")).toMatch(/^[a-f0-9-]{36}$/);
    expect(await response.json()).toEqual({ data: { id: "example" } });
  });

  it("normalizes failures without leaking exception contents", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const api = apiRoute(() => { throw new Error("private vendor response"); });
    const response = await api(new Request(origin), context);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR", message: "An unexpected error occurred.",
        requestId: response.headers.get("X-Request-Id"),
      },
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("private vendor response"));
  });

  it("distinguishes malformed, oversized, and invalid JSON", async () => {
    const api = apiRoute(async (request) => ok(await readJson(request, bodySchema, 64)));
    const run = (body: BodyInit) => api(new Request(origin, { method: "POST", headers, body }), context);

    const malformed = await run("{");
    expect(malformed.status).toBe(400);
    const oversized = await run(JSON.stringify({ name: "abc".repeat(32) }));
    expect(oversized.status).toBe(413);
    const invalid = await run('{"name":9}');
    expect(invalid.status).toBe(422);
    expect((await invalid.json()).error.fieldErrors).toEqual({ name: ["Invalid value."] });
    const extra = await run('{"name":"Eva","secret-caller-key":"value"}');
    expect(await extra.text()).not.toContain("secret-caller-key");
    expect(await (await run('{"name":"Eva"}')).json()).toEqual({ data: { name: "Eva" } });
  });

  it("validates pagination and rejects repeated parameters and invalid cursors", () => {
    const schema = paginationQuery.strict();
    expect(readQuery(new Request(origin), schema)).toEqual({ limit: 25 });
    expect(readQuery(new Request(`${origin}?limit=100`), schema)).toEqual({ limit: 100 });
    expect(() => readQuery(new Request(`${origin}?limit=101`), schema)).toThrow();
    expect(() => readQuery(new Request(`${origin}?limit=1&limit=2`), schema)).toThrow();
    const cursorSchema = z.strictObject({ id: z.uuid(), createdAt: z.iso.datetime() });
    const boundary = { id: "c2d0248a-552a-4ae9-bbb4-f9ab44867d07", createdAt: "2026-12-21T13:00:00Z" };
    expect(decodeCursor(encodeCursor(boundary), cursorSchema)).toEqual(boundary);
    expect(() => decodeCursor(encodeCursor({ id: 1 }), cursorSchema)).toThrow();
  });

  it("requires the configured origin for cookie-authenticated writes", () => {
    expect(() => assertSameOrigin(new Request(origin, { headers: { Origin: origin } }), origin)).not.toThrow();
    expect(() => assertSameOrigin(new Request(origin), origin)).toThrow();
    expect(() => assertSameOrigin(new Request(origin, {
      headers: { Origin: "https://other.example", Host: "other.example", "X-Forwarded-Host": "other.example" },
    }), origin)).toThrow();
  });
});

describe("runtime configuration and scheduler policy", () => {
  it("fails closed for missing or invalid runtime settings without exposing their values", () => {
    expect(() => runtimeConfig({})).toThrow("The service is temporarily unavailable.");
    expect(() => runtimeConfig({
      APP_URL: "http://localhost:3000", VERCEL: "1",
      DATABASE_URL: "postgresql://user:private-value@localhost/runtime", JOBS_SECRET: secret,
    })).toThrow("The service is temporarily unavailable.");
  });

  it("accepts Vercel's path-schedule bearer secret and rejects unauthenticated requests", () => {
    const config = runtimeConfig({
      APP_URL: origin, DATABASE_URL: "postgresql://localhost/runtime", CRON_SECRET: secret,
    });
    expect(config.appOrigin).toBe(origin);
    expect(() => requireScheduler(new Request(origin), config.jobsSecret)).toThrow();
    expect(() => requireScheduler(new Request(origin, {
      headers: { Authorization: "Bearer wrong" },
    }), config.jobsSecret)).toThrow();
    expect(() => requireScheduler(new Request(origin, {
      headers: { Authorization: `Bearer ${secret}` },
    }), config.jobsSecret)).not.toThrow();
  });
});
