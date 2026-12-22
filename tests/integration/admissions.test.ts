import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createAccess } from "@/server/auth/access";
import * as s from "@/server/db/schema";
import { MailError } from "@/server/integrations/email/send";
import { dispatchQueuedJob } from "@/server/jobs/drain";
import {
  browseApplications, changeOwnApplication, decideApplication, getApplication, reopen, reviewApplications, submitApplication,
} from "@/server/modules/admissions/applications";
import { createCohort, createSemester, getCohort, getPublicCohort, listPublicCohorts, moveCohort, patchCohort, patchSemester } from "@/server/modules/admissions/cohorts";
import { decisionEmailKey, decisionJobKind, deliverDecision } from "@/server/modules/admissions/decision-mail";
import { changeEnrolment, directEnrol, ownEnrolments } from "@/server/modules/admissions/enrolments";
import { bootstrapLeader, changeMembership, getMe } from "@/server/modules/members/service";
import { testDatabase, testIdentity } from "./support/database";

const notice = "test-notice-v1";
const application = {
  fullName: "Student Fixture", programmeOfStudy: "Computer Science", motivation: "I want to learn and work with my peers.",
  privacyNoticeVersion: notice, personalEmailConfirmed: true as const,
};
let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let semesterId: string;
const createId = randomUUID;

beforeAll(async () => {
  vi.stubEnv("PRIVACY_NOTICE_VERSION", notice);
  database = await testDatabase();
  leader = await testIdentity(database.db);
  await bootstrapLeader(database.db, leader.user.id, createId());
  const semester = await createSemester(database.db, leader.access, {
    name: "Test Semester", slug: "test-semester", startDate: "2026-01-01", endDate: "2026-12-31",
  }, createId());
  semesterId = semester.id;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await database?.close();
});

async function cohortFixture(capacity?: number, publish = true) {
  const { db } = database;
  const now = Date.now();
  const cohort = await createCohort(db, leader.access, {
    name: "Test Cohort", slug: `test-${randomUUID()}`, semesterId, capacity, description: "Public details.",
    registrationEnabled: true, registrationOpensAt: new Date(now - 60_000), registrationClosesAt: new Date(now + 1800_000),
    startsAt: new Date(now), endsAt: new Date(now + 86400_000),
  }, createId());
  return publish ? moveCohort(db, leader.access, cohort.id, { lifecycle: "UPCOMING", version: 1 }, createId()) : cohort;
}

it("projects only published public fields and applies registration boundaries at the database clock", async () => {
  const { db } = database;
  const cohort = await cohortFixture(2, false);
  await expect(getPublicCohort(db, cohort.slug)).rejects.toMatchObject({ status: 404 });
  const applicant = await testIdentity(db);
  await expect(submitApplication(db, applicant.access, cohort.id, application, createId())).rejects.toMatchObject({ status: 404 });
  await expect(moveCohort(db, leader.access, cohort.id, { lifecycle: "ACTIVE", version: 1 }, createId())).rejects.toMatchObject({ status: 409 });
  const published = await moveCohort(db, leader.access, cohort.id, { lifecycle: "UPCOMING", version: 1 }, createId());
  expect(published.registrationOpen).toBe(true);
  const dto = await getPublicCohort(db, cohort.slug);
  expect(dto).toMatchObject({ registrationOpen: true, description: "Public details." });
  expect(dto).not.toHaveProperty("capacity");
  expect(dto).not.toHaveProperty("counts");
  await expect(patchCohort(db, leader.access, cohort.id, { slug: "different", version: 2 }, createId())).rejects.toMatchObject({ status: 409 });
  await db.update(s.cohorts).set({ registrationOpensAt: sql`statement_timestamp() + interval '5 minutes'` }).where(eq(s.cohorts.id, cohort.id));
  await expect(submitApplication(db, applicant.access, cohort.id, application, createId())).rejects.toMatchObject({ status: 409 });
  await db.update(s.cohorts).set({ registrationOpensAt: sql`statement_timestamp() - interval '1 second'`,
    registrationClosesAt: sql`statement_timestamp()` }).where(eq(s.cohorts.id, cohort.id));
  expect((await listPublicCohorts(db, { limit: 10, registrationOpen: false })).data.some(({ id }) => id === cohort.id)).toBe(true);
  expect((await getPublicCohort(db, cohort.slug)).registrationOpen).toBe(false);
});

it("publishes an upcoming cohort before its registration window is set", async () => {
  const { db } = database;
  const cohort = await createCohort(db, leader.access, {
    name: "Future cohort", slug: "future-cohort", semesterId, description: "The timetable is available.",
    registrationEnabled: false, startsAt: new Date("2027-01-13"), endsAt: new Date("2027-04-02"),
  }, createId());
  const published = await moveCohort(db, leader.access, cohort.id, { lifecycle: "UPCOMING", version: 1 }, createId());
  expect(await getPublicCohort(db, cohort.slug)).toMatchObject({
    lifecycle: "UPCOMING", registrationOpensAt: null, registrationClosesAt: null, registrationOpen: false,
  });
  await expect(patchCohort(db, leader.access, cohort.id, {
    version: published.version, registrationEnabled: true,
  }, createId())).rejects.toMatchObject({ status: 422 });
  await expect(patchCohort(db, leader.access, cohort.id, {
    version: published.version, registrationEnabled: true,
    registrationOpensAt: new Date("2027-01-04"), registrationClosesAt: new Date("2027-01-12"),
  }, createId())).resolves.toMatchObject({ registrationEnabled: true });
});

it("rejects unauthenticated, expired and institutional identities and enforces consent and ownership", async () => {
  const { db } = database;
  const cohort = await cohortFixture();
  const expired = await testIdentity(db, "expired-session@example.com", true);
  const blocked = await testIdentity(db, "student@department.usiu.ac.ke");
  const applicant = await testIdentity(db);
  const other = await testIdentity(db);
  for (const [access, status] of [[createAccess(db, undefined), 401], [expired.access, 401], [blocked.access, 403]] as const) {
    await expect(submitApplication(db, access, cohort.id, application, createId())).rejects.toMatchObject({ status });
  }
  await expect(submitApplication(db, applicant.access, cohort.id, { ...application, privacyNoticeVersion: "old" }, createId()))
    .rejects.toMatchObject({ status: 422 });
  const results = await Promise.all(Array.from({ length: 5 }, () =>
    submitApplication(db, applicant.access, cohort.id, application, createId(), "form-request")));
  expect(new Set(results.map(({ id }) => id)).size).toBe(1);
  const [record] = results;
  await expect(submitApplication(db, applicant.access, cohort.id, { ...application, fullName: "Changed Name" }, createId(), "form-request"))
    .rejects.toMatchObject({ status: 409 });
  await expect(submitApplication(db, applicant.access, cohort.id, application, createId(), "different-request"))
    .rejects.toMatchObject({ status: 409 });
  await expect(getApplication(db, other.access, record.id, false)).rejects.toMatchObject({ status: 404 });
  await expect(browseApplications(db, { userId: other.user.id }, { limit: 10 })).resolves.toMatchObject({ data: [] });
  expect((await getMe(db, applicant.access)).pendingApplications.map(({ id }) => id)).toEqual([record.id]);
  const amended = await changeOwnApplication(db, applicant.access, record.id, { yearOfStudy: 3, version: 1 }, createId());
  expect(amended).toMatchObject({ yearOfStudy: 3, version: 2 });
  expect(amended).not.toHaveProperty("reviewerNote");
  await expect(applicant.access.policy().requireCohortAccess(cohort.id, "read")).rejects.toMatchObject({ status: 403 });
});

it("serializes approvals, grants a single membership and enrolment, and records one audit and decision email", async () => {
  const { db } = database;
  const cohort = await cohortFixture(1);
  const first = await testIdentity(db);
  const second = await testIdentity(db);
  const bootstrapSuccessor = await testIdentity(db);
  await db.insert(s.clubMemberships).values({ userId: bootstrapSuccessor.user.id, changedByUserId: leader.user.id, role: "LEADER" });
  const ids = await Promise.all([first, second].map((person) => submitApplication(db, person.access, cohort.id, application, createId())));
  const decisions = await Promise.allSettled(ids.map((record, index) =>
    decideApplication(db, index ? bootstrapSuccessor.access : leader.access, record.id, { decision: "APPROVE", version: 1 }, createId(), "approve")));
  const winnerIndex = decisions.findIndex((decision) => decision.status === "fulfilled");
  expect(decisions.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
  expect(decisions[1 - winnerIndex]).toMatchObject({ status: "rejected", reason: { status: 409 } });
  const winner = [first, second][winnerIndex];
  const winningLeader = [leader, bootstrapSuccessor][winnerIndex];
  const id = ids[winnerIndex].id;
  await expect(decideApplication(db, winningLeader.access, id, { decision: "APPROVE", version: 1 }, createId(), "approve"))
    .resolves.toMatchObject({ data: { status: "APPROVED" }, dedupeKey: null });
  expect(await db.select().from(s.cohortEnrolments).where(eq(s.cohortEnrolments.cohortId, cohort.id))).toHaveLength(1);
  expect(await db.select().from(s.clubMemberships).where(eq(s.clubMemberships.userId, winner.user.id))).toHaveLength(1);
  expect(await db.select().from(s.clubMemberships).where(eq(s.clubMemberships.userId, [first, second][1 - winnerIndex].user.id))).toHaveLength(0);
  expect(await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.resourceId, id), eq(s.auditEvents.action, "application.decision")))).toHaveLength(1);
  expect(await db.select().from(s.outboxJobs).where(eq(s.outboxJobs.dedupeKey, decisionEmailKey(id, 2)))).toHaveLength(1);
  await expect(winner.access.policy().requireCohortAccess(cohort.id, "participate")).resolves.toMatchObject({ role: "MEMBER" });
  await expect(winner.access.policy().requireCohortAccess(createId(), "read")).rejects.toMatchObject({ status: 403 });
  expect(await getCohort(db, leader.access, cohort.id)).toMatchObject({ counts: { activeEnrolments: 1, applications: 2 } });

  const sender = vi.fn().mockRejectedValueOnce(new MailError("EMAIL_UNCERTAIN")).mockResolvedValue("resend-fixture-decision");
  const handlers = new Map([[decisionJobKind, (job: Parameters<typeof deliverDecision>[1], signal: AbortSignal) =>
    deliverDecision(db, job, signal, { origin: "http://localhost:3000", limits: { day: 100, month: 3000, reserve: 20 }, send: sender })]]);
  const dedupeKey = decisionEmailKey(id, 2);
  await dispatchQueuedJob(db, handlers, decisionJobKind, dedupeKey);
  expect(sender).toHaveBeenCalledTimes(1);
  await expect(winner.access.policy().requireCohortAccess(cohort.id, "read")).resolves.toBeTruthy();
  await db.update(s.outboxJobs).set({ availableAt: new Date(0) }).where(eq(s.outboxJobs.dedupeKey, dedupeKey));
  await dispatchQueuedJob(db, handlers, decisionJobKind, dedupeKey);
  await dispatchQueuedJob(db, handlers, decisionJobKind, dedupeKey);
  expect(sender).toHaveBeenCalledTimes(2);
  expect(sender.mock.calls[0].slice(0, 2)).toEqual(sender.mock.calls[1].slice(0, 2));
  expect(await db.select().from(s.emailDeliveries).where(eq(s.emailDeliveries.dedupeKey, dedupeKey))).toMatchObject([
    { state: "SENT", providerMessageId: "resend-fixture-decision" },
  ]);
});

it("keeps rejected and withdrawn applications private and reopens only eligible statuses", async () => {
  const { db } = database;
  const cohort = await cohortFixture();
  const applicant = await testIdentity(db);
  const existing = await testIdentity(db);
  await db.insert(s.clubMemberships).values({ userId: existing.user.id, changedByUserId: leader.user.id });
  const record = await submitApplication(db, applicant.access, cohort.id, application, createId());
  await expect(applicant.access.policy().requireCohortAccess(cohort.id, "read")).rejects.toMatchObject({ status: 403 });
  await decideApplication(db, leader.access, record.id, {
    decision: "REJECT", version: 1, reviewerNote: "Private reviewer note", publicDecisionMessage: "Please reapply.",
  }, createId());
  const own = await getApplication(db, applicant.access, record.id, false);
  expect(own).toMatchObject({ status: "REJECTED", publicDecisionMessage: "Please reapply." });
  expect(own).not.toHaveProperty("reviewerNote");
  await expect(getApplication(db, leader.access, record.id, true)).resolves.toMatchObject({ reviewerNote: "Private reviewer note" });
  expect((await reviewApplications(db, leader.access, cohort.id, { limit: 1, search: applicant.user.email })).data).toHaveLength(1);
  await reopen(db, leader.access, record.id, { version: 2, reason: "Review again" }, createId());
  const withdrawn = await changeOwnApplication(db, applicant.access, record.id, { version: 3 }, createId(), true);
  expect(withdrawn.status).toBe("WITHDRAWN");
  for (const person of [applicant, existing]) {
    await expect(person.access.policy().requireCohortAccess(cohort.id, "read")).rejects.toMatchObject({ status: 403 });
  }
  await expect(reopen(db, leader.access, record.id, { version: 4, reason: "Review once more" }, createId())).resolves.toMatchObject({ status: "PENDING" });
});

it("preserves enrolment history across suspension, removal, explicit reinstatement, completion, and archive", async () => {
  const { db } = database;
  const cohort = await cohortFixture();
  const first = await testIdentity(db);
  const second = await testIdentity(db);
  await db.insert(s.clubMemberships).values([first, second].map(({ user }) => ({ userId: user.id, changedByUserId: leader.user.id })));
  const enrolments = await Promise.all([first, second].map(({ user }) =>
    directEnrol(db, leader.access, cohort.id, { userId: user.id }, createId())));
  await expect(patchCohort(db, leader.access, cohort.id, { capacity: 1, version: 2 }, createId())).rejects.toMatchObject({ status: 409 });
  await changeMembership(db, leader.access, first.user.id, createId(), { status: "SUSPENDED", version: 1 });
  await expect(first.access.policy().requireCohortAccess(cohort.id, "read")).rejects.toMatchObject({ status: 401 });
  expect((await ownEnrolments(db, first.user.id, { limit: 10 })).data[0].status).toBe("ACTIVE");
  await changeMembership(db, leader.access, first.user.id, createId(), { status: "REMOVED", version: 2 });
  expect((await ownEnrolments(db, first.user.id, { limit: 10 })).data[0]).toMatchObject({ id: enrolments[0].id, status: "WITHDRAWN" });
  await changeMembership(db, leader.access, first.user.id, createId(), { status: "ACTIVE", version: 3 });
  expect((await ownEnrolments(db, first.user.id, { limit: 10 })).data[0].status).toBe("WITHDRAWN");
  await changeEnrolment(db, leader.access, cohort.id, first.user.id, { status: "ACTIVE", version: 2, reason: "Returning member" }, createId());
  await moveCohort(db, leader.access, cohort.id, { lifecycle: "ACTIVE", version: 2 }, createId());
  await moveCohort(db, leader.access, cohort.id, { lifecycle: "COMPLETED", version: 3 }, createId());
  await expect(second.access.policy().requireCohortAccess(cohort.id, "participate")).rejects.toMatchObject({ status: 403 });
  await expect(second.access.policy().requireCohortAccess(cohort.id, "read")).resolves.toBeTruthy();
  await moveCohort(db, leader.access, cohort.id, { lifecycle: "ARCHIVED", version: 4 }, createId());
  await expect(getPublicCohort(db, cohort.slug)).rejects.toMatchObject({ status: 404 });
  await expect(second.access.policy().requireCohortAccess(cohort.id, "read")).resolves.toBeTruthy();
  expect(await db.select().from(s.cohortEnrolments).where(eq(s.cohortEnrolments.cohortId, cohort.id)))
    .toEqual(expect.arrayContaining(enrolments.map((row) => expect.objectContaining({ id: row.id, status: "COMPLETED" }))));
  await expect(patchSemester(db, leader.access, semesterId, { status: "COMPLETED", version: 1 }, createId())).rejects.toMatchObject({ status: 409 });
});

it("requires explicit restoration before approving a suspended applicant and preserves the leader role on approval", async () => {
  const { db } = database;
  const cohort = await cohortFixture();
  const candidate = await testIdentity(db);
  await db.insert(s.clubMemberships).values({ userId: candidate.user.id, changedByUserId: leader.user.id, status: "SUSPENDED" });
  const record = await submitApplication(db, candidate.access, cohort.id, application, createId());
  await expect(decideApplication(db, leader.access, record.id, { version: 1, decision: "APPROVE" }, createId())).rejects.toMatchObject({ status: 409 });
  await changeMembership(db, leader.access, candidate.user.id, createId(), { status: "ACTIVE", version: 1 });
  await changeMembership(db, leader.access, candidate.user.id, createId(), { role: "LEADER", version: 2 });
  await decideApplication(db, leader.access, record.id, { version: 1, decision: "APPROVE" }, createId());
  await expect(candidate.access.policy().requireLeader()).resolves.toMatchObject({ role: "LEADER" });
});
