import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { renderToReadableStream } from "react-dom/server";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import Overview from "@/app/(member)/app/page";
import { requireMemberPage } from "@/app/(member)/app/data";
import Settings from "@/app/account/profile/page";
import { portalHome, requireAccount } from "@/app/account/session";
import { clubMemberships, cohorts } from "@/server/db/schema";
import { decideApplication, submitApplication } from "@/server/modules/admissions/applications";
import { createCohort, createSemester, moveCohort } from "@/server/modules/admissions/cohorts";
import { bootstrapLeader } from "@/server/modules/members/service";
import { springIntake } from "@/shared/programme";
import { testDatabase, testIdentity } from "./support/database";

// Supply the request context normally provided by Next. Sessions and permissions use the test database.
let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let token: string | undefined;
vi.mock("@/server/db", () => ({ getDatabase: () => database.db }));
vi.mock("next/server", async original => ({ ...await original<typeof import("next/server")>(), connection: async () => {} }));
vi.mock("next/headers", () => ({
  cookies: async () => new Map([["authjs.session-token", { value: token }]]),
}));
vi.mock("next/navigation", async original => ({
  ...await original<typeof import("next/navigation")>(), useRouter: () => ({}),
  redirect: (to: string) => { throw new Error("Redirect to " + to); },
}));

const props = (search = {}) => ({ params: Promise.resolve({}), searchParams: Promise.resolve(search) });
const privacyNoticeVersion = "portal-test";

beforeAll(async () => {
  vi.stubEnv("APP_URL", "http://localhost:3000");
  vi.stubEnv("DATABASE_URL", "postgresql://localhost/portal_test");
  vi.stubEnv("JOBS_SECRET", "test".repeat(10));
  vi.stubEnv("PRIVACY_NOTICE_VERSION", privacyNoticeVersion);
  vi.stubEnv("PRIVACY_NOTICE_TEXT", "Fixture privacy notice");
  database = await testDatabase();
  leader = await testIdentity(database.db);
  await bootstrapLeader(database.db, leader.user.id, randomUUID());
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await database?.close();
});

async function markup(page: ReturnType<typeof Settings | typeof Overview>) {
  const stream = await renderToReadableStream(await page);
  await stream.allReady;
  return new Response(stream).text();
}

it("requires sign-in for the portal and account settings, including expired sessions", async () => {
  for (const session of [undefined, (await testIdentity(database.db, undefined, true)).token]) {
    token = session;
    await expect(Overview(props())).rejects.toThrow("Redirect to /sign-in?returnTo=%2Fapp");
    await expect(Settings(props())).rejects.toThrow("Redirect to /sign-in?returnTo=%2Faccount%2Fprofile");
  }
});

it("keeps account settings in the current authorized workspace, even when a query parameter is forged", async () => {
  token = leader.token;
  expect(portalHome((await requireAccount("/account")).me)).toBe("/admin");
  expect(await markup(Settings(props()))).toContain('href="/admin/audit"');
  const switched = await markup(Settings(props({ workspace: "member" })));
  expect(switched).toContain('href="/account/applications?workspace=member"');
  expect(switched).not.toContain('href="/admin/audit"');

  const { db } = database;
  const inactive = await testIdentity(db);
  token = inactive.token;
  for (const status of ["SUSPENDED", "REMOVED"] as const) {
    const state = { status, removedAt: status === "REMOVED" ? new Date() : null };
    await db.insert(clubMemberships).values({
      ...state, userId: inactive.user.id, role: "LEADER", changedByUserId: leader.user.id,
    }).onConflictDoUpdate({ target: clubMemberships.userId, set: state });
    await expect(Overview(props())).rejects.toThrow("Redirect to /account/applications");
    const settings = await markup(Settings(props({ workspace: "member" })));
    expect(settings).toContain(inactive.user.email);
    expect(settings).not.toMatch(/href="\/(app|admin)/);
  }
});

it("restricts learning data until approval and only invites registration for the published Friday Studio cohort", async () => {
  const { db } = database;
  const regular = await testIdentity(db);
  token = regular.token;
  expect(portalHome((await requireAccount("/account")).me)).toBe("/app");
  for (const path of ["/app/members", "/app/reports", "/app/assignments/" + randomUUID()]) {
    await expect(requireMemberPage(path)).rejects.toThrow("Redirect to /app");
  }
  const settings = await markup(Settings(props({ workspace: "member" })));
  expect(settings).toContain(regular.user.email);
  expect(settings).not.toMatch(/href="\/(admin|app\/)/);

  const semester = await createSemester(db, leader.access, {
    name: "Test semester", slug: "portal-test", startDate: "2027-01-01", endDate: "2027-05-01",
  }, randomUUID());
  const cohort = await createCohort(db, leader.access, {
    name: "Studio fixture", slug: springIntake.slug, semesterId: semester.id, description: "Test cohort",
    registrationEnabled: true, registrationOpensAt: new Date(Date.now() - 60_000),
    registrationClosesAt: new Date(Date.now() + 3600_000), startsAt: new Date(Date.now() + 86400_000),
    endsAt: new Date(Date.now() + 30 * 86400_000),
  }, randomUUID());
  const restricted = await markup(Overview(props({ cohort: cohort.id })));
  expect(restricted).toContain("Register for Friday Studio");
  expect(restricted).not.toContain(cohort.id);
  expect(restricted).not.toMatch(/Studio fixture|Start application|href="\/(admin|app\/)/);
  await moveCohort(db, leader.access, cohort.id, { version: 1, lifecycle: "UPCOMING" }, randomUUID());
  vi.stubEnv("PRIVACY_NOTICE_TEXT", "");
  expect(await markup(Overview(props()))).toContain("Applications are paused");
  vi.stubEnv("PRIVACY_NOTICE_TEXT", "Fixture privacy notice");
  const open = await markup(Overview(props()));
  expect(open).toContain('href="/register/' + springIntake.slug + '"');
  expect(open).toContain("Start application");
  const application = await submitApplication(db, regular.access, cohort.id, {
    fullName: "Test applicant", programmeOfStudy: "Computing", motivation: "I enjoy learning in a group.",
    personalEmailConfirmed: true, privacyNoticeVersion,
  }, randomUUID());
  await db.update(cohorts).set({ registrationEnabled: false }).where(eq(cohorts.id, cohort.id));
  const pending = await markup(Overview(props()));
  expect(pending).toContain('href="/account/applications/' + application.id + '"');
  expect(pending).not.toContain("Start application");
  token = (await testIdentity(db)).token;
  const closed = await markup(Overview(props()));
  expect(closed).toContain("Registration is currently closed");
  expect(closed).not.toContain(application.id);
  token = regular.token;
  await decideApplication(db, leader.access, application.id, { decision: "APPROVE", version: 1 }, randomUUID());
  const enrolled = await markup(Overview(props()));
  expect(enrolled).toContain('href="/app/cohorts/' + cohort.id + '/assignments"');
  expect(enrolled).not.toContain("Register for Friday Studio");
});
