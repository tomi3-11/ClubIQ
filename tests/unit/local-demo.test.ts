import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sessionCookie } from "@/server/auth/config";
import { localDemo } from "@/server/auth/local-demo";

const origin = "http://localhost:3000";
const host = new URL(origin).host;
const request = { headers: new Headers({ host }), cookies: new Set(["clubiq.demo-3000"]) };

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("APP_URL", origin);
  vi.stubEnv("DATABASE_URL", "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq");
  vi.stubEnv("CLUBIQ_LOCAL_DEMO", undefined);
  vi.stubEnv("VERCEL", undefined);
});

afterEach(() => vi.unstubAllEnvs());

it("selects only a local demo cookie belonging to the current development server", () => {
  expect(sessionCookie(origin, request).name).toBe("clubiq.demo-3000");
  expect(sessionCookie(origin, { ...request, cookies: new Set(["clubiq.demo-3100"]) }).name).toBe("authjs.session-token");
  expect(localDemo("localhost:3100")).toBeNull();
  expect(localDemo(null)).toBeNull();
  vi.stubEnv("CLUBIQ_LOCAL_DEMO", "0");
  expect(localDemo(host)).toBeNull();
});

it.each([
  ["NODE_ENV", "production"],
  ["VERCEL", "1"],
  ["DATABASE_URL", "postgresql://example.test/clubiq"],
  ["DATABASE_URL", "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/other"],
  ["APP_URL", "http://preview.example.test"],
])("ignores the demo flag and cookie outside the local preview (%s)", (key, value) => {
  vi.stubEnv("CLUBIQ_LOCAL_DEMO", "1");
  vi.stubEnv(key, value);
  expect(localDemo(new URL(process.env.APP_URL!).host)).toBeNull();
  expect(sessionCookie(origin, request).name).toBe("authjs.session-token");
});
