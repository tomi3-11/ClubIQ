import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { clubMemberships, clubSessions, tracks } from "@/server/db/schema";
import { createCohort, createSemester, moveCohort } from "@/server/modules/admissions/cohorts";
import { directEnrol } from "@/server/modules/admissions/enrolments";
import { editRevision, type Week } from "@/server/modules/curriculum/input";
import {
  createDraft, createRoadmap, createTrack, getRoadmap, listTracks, publicRoadmap, publicRoadmaps,
  publishRevision, unpublishRoadmap, updateRevision, updateTrack,
} from "@/server/modules/curriculum/roadmaps";
import { attach, createSession, getSession, listPinned, listSessions, updateSession } from "@/server/modules/curriculum/sessions";
import { bootstrapLeader } from "@/server/modules/members/service";
import { testDatabase, testIdentity } from "./support/database";

let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let semester: string;
let seeded: { id: string; slug: string };
const id = randomUUID;
const weeks: Week[] = [{
  weekNumber: 1, title: "Introduction", objectives: ["Build a working example"], milestone: "First project",
  resources: [{ title: "Reference", url: "https://example.com/reference" }],
  templates: [
    { position: 1, title: "First topic", description: "Bring a notebook.", objectives: ["Practice"], suggestedWeekday: 3 },
    { position: 2, title: "Second topic", description: "Review the examples.", objectives: ["Discuss"], suggestedWeekday: 7 },
  ],
}];

beforeAll(async () => {
  database = await testDatabase();
  leader = await testIdentity(database.db);
  await bootstrapLeader(database.db, leader.user.id, id());
  const [track] = await database.db.select().from(tracks).where(eq(tracks.slug, "leetcode"));
  seeded = track;
  semester = (await createSemester(database.db, leader.access, {
    name: "Semester", slug: "test-semester", startDate: "2026-01-01", endDate: "2026-12-31",
  }, id())).id;
});

afterAll(async () => database?.close());

async function roadmapFixture() {
  return createRoadmap(database.db, leader.access, { trackId: seeded.id, slug: `roadmap-${id()}`, title: "Initial", summary: "Overview" }, id());
}

async function publish(roadmap: Awaited<ReturnType<typeof roadmapFixture>>) {
  const updated = await updateRevision(database.db, leader.access, roadmap.draft.id, {
    version: 1, title: "First Revision", summary: "Published overview", weeks,
  }, id());
  return publishRevision(database.db, leader.access, updated.id, updated.version, id());
}

async function cohortFixture(people: Awaited<ReturnType<typeof testIdentity>>[] = []) {
  const { db } = database;
  const now = Date.now();
  const cohort = await createCohort(db, leader.access, {
    name: "Cohort", slug: `test-${id()}`, semesterId: semester, description: "Details",
    registrationEnabled: true, registrationOpensAt: new Date(now - 60_000), registrationClosesAt: new Date(now + 3600_000),
    startsAt: new Date(now), endsAt: new Date(now + 14 * 86400_000),
  }, id());
  await moveCohort(db, leader.access, cohort.id, { lifecycle: "UPCOMING", version: 1 }, id());
  for (const person of people) {
    await db.insert(clubMemberships).values({ userId: person.user.id, changedByUserId: leader.user.id });
    await directEnrol(db, leader.access, cohort.id, { userId: person.user.id }, id());
  }
  return moveCohort(db, leader.access, cohort.id, { lifecycle: "ACTIVE", version: 2 }, id());
}

const slot = (weekId: string, templateId?: string) => ({
  weekId, templateId, title: "Working session", description: "Practice examples.", location: "https://meet.example.com/private",
  startsAt: new Date("2026-12-27T12:00:00Z"), endsAt: new Date("2026-12-27T13:00:00Z"),
});

it("seeds both tracks, permits another track, and rejects unsafe resource URLs", async () => {
  const { db } = database;
  expect((await listTracks(db, leader.access, { limit: 10 })).data.map(({ slug }) => slug)).toEqual(expect.arrayContaining(["leetcode", "app-factory"]));
  const track = await createTrack(db, leader.access, { slug: "third-track", name: "Third track", description: "Details", sortOrder: 30 }, id());
  expect(track.slug).toBe("third-track");
  await expect(updateTrack(db, leader.access, track.id, { archived: true, version: 1 }, id())).resolves.toMatchObject({ archivedAt: expect.any(String) });
  expect(editRevision.safeParse({ title: "Title", summary: "Safe", version: 1, weeks: [
    { ...weeks[0], resources: [{ title: "Unsafe", url: "javascript:alert(1)" }] },
  ] }).success).toBe(false);
});

it("publishes only fully validated revisions and never leaks drafts into the public view", async () => {
  const { db } = database;
  const roadmap = await roadmapFixture();
  await expect(publicRoadmap(db, roadmap.slug)).rejects.toMatchObject({ status: 404 });
  await expect(publishRevision(db, leader.access, roadmap.draft.id, 1, id())).rejects.toMatchObject({ status: 422 });
  await expect(updateRevision(db, leader.access, roadmap.draft.id, {
    version: 1, title: "Out of sequence", summary: "Description", weeks: [{ ...weeks[0], weekNumber: 2 }],
  }, id())).rejects.toMatchObject({ status: 422 });
  const published = await publish(roadmap);
  const dto = await publicRoadmap(db, roadmap.slug);
  expect(dto).toMatchObject({ title: published.title, currentRevision: { id: published.id }, weeks: [{ templates: [{}, {}] }] });
  expect(dto.currentRevision).not.toHaveProperty("publishedByUserId");
  expect((await publicRoadmaps(db, { limit: 20, track: "leetcode" })).data.find(({ slug }) => slug === roadmap.slug))
    .toMatchObject({ weekCount: 1, milestoneCount: 1 });
  await expect(updateRevision(db, leader.access, published.id, {
    version: published.version, title: "Edit prevention", summary: "Description", weeks,
  }, id())).rejects.toMatchObject({ status: 409 });
  const draft = await createDraft(db, leader.access, roadmap.id, published.id, id());
  expect(draft.weeks[0].id).not.toBe(published.weeks[0].id);
  await updateRevision(db, leader.access, draft.id, { version: 1, title: "Draft Only", summary: "Unpublished", weeks }, id());
  expect((await publicRoadmap(db, roadmap.slug)).title).toBe("First Revision");
  const current = await getRoadmap(db, leader.access, roadmap.id, { limit: 20 });
  await unpublishRoadmap(db, leader.access, roadmap.id, current.version, id());
  await expect(publicRoadmap(db, roadmap.slug)).rejects.toMatchObject({ status: 404 });
});

it("pins the original public revision and keeps historical sessions after a replacement revision is published", async () => {
  const { db } = database;
  const member = await testIdentity(db);
  const cohort = await cohortFixture([member]);
  const roadmap = await roadmapFixture();
  const original = await publish(roadmap);
  const week = original.weeks[0];
  const pin = await attach(db, leader.access, cohort.id, {
    revisionId: original.id, sessions: [slot(week.id, week.templates[0].id), { ...slot(week.id), title: "Extra Sunday session" }],
  }, id());
  expect(pin.sessions).toHaveLength(2);
  const draft = await createDraft(db, leader.access, roadmap.id, undefined, id());
  const edited = await updateRevision(db, leader.access, draft.id, { version: 1, title: "New Public Revision", summary: "Next", weeks }, id());
  await publishRevision(db, leader.access, edited.id, edited.version, id());
  expect((await publicRoadmap(db, roadmap.slug)).title).toBe("New Public Revision");
  expect((await listPinned(db, member.access, cohort.id, { limit: 10 })).data[0].revision.id).toBe(original.id);
  await expect(attach(db, leader.access, cohort.id, { revisionId: draft.id }, id())).rejects.toMatchObject({ status: 409 });
  const session = pin.sessions[1];
  const saved = await updateSession(db, leader.access, session.id, {
    version: 1, startsAt: new Date("2026-12-27T12:30:00Z"), visibility: "PUBLISHED",
  }, id());
  const cancelled = await updateSession(db, leader.access, session.id, { version: saved.version, status: "CANCELLED" }, id());
  expect(cancelled).toMatchObject({ startsAt: "2026-12-27T12:30:00.000Z", status: "CANCELLED" });
  const visible = await listSessions(db, member.access, cohort.id, { limit: 10, track: "leetcode", week: 1 });
  expect(visible.data.map(({ id }) => id)).toEqual([session.id]);
  expect(JSON.stringify(await publicRoadmap(db, roadmap.slug))).not.toContain("meet.example.com");
  expect(await db.select().from(clubSessions).where(eq(clubSessions.cohortRoadmapId, pin.id))).toHaveLength(2);
});

it("checks the actual cohort, week and template and keeps completed cohort history read-only", async () => {
  const { db } = database;
  const member = await testIdentity(db);
  const outsider = await testIdentity(db);
  const cohort = await cohortFixture([member]);
  const otherCohort = await cohortFixture([outsider]);
  const first = await publish(await roadmapFixture());
  const second = await publish(await roadmapFixture());
  const pinned = await attach(db, leader.access, cohort.id, { revisionId: first.id }, id());
  const otherPin = await attach(db, leader.access, otherCohort.id, { revisionId: second.id }, id());
  const week = first.weeks[0];
  const otherWeek = second.weeks[0];
  const good = { cohortRoadmapId: pinned.id, ...slot(week.id, week.templates[0].id) };
  await expect(createSession(db, leader.access, cohort.id, { ...good, cohortRoadmapId: otherPin.id }, id())).rejects.toMatchObject({ status: 404 });
  await expect(createSession(db, leader.access, cohort.id, { ...good, weekId: otherWeek.id }, id())).rejects.toMatchObject({ status: 422 });
  await expect(createSession(db, leader.access, cohort.id, { ...good, templateId: otherWeek.templates[0].id }, id())).rejects.toMatchObject({ status: 422 });
  const session = await createSession(db, leader.access, cohort.id, good, id());
  await expect(getSession(db, member.access, session.id)).rejects.toMatchObject({ status: 404 });
  await updateSession(db, leader.access, session.id, { version: 1, visibility: "PUBLISHED" }, id());
  await expect(getSession(db, outsider.access, session.id)).rejects.toMatchObject({ status: 404 });
  await expect(listSessions(db, outsider.access, cohort.id, { limit: 10 })).rejects.toMatchObject({ status: 403 });
  await moveCohort(db, leader.access, cohort.id, { version: 3, lifecycle: "COMPLETED" }, id());
  await expect(getSession(db, member.access, session.id)).resolves.toMatchObject({ id: session.id });
  await expect(createSession(db, leader.access, cohort.id, good, id())).rejects.toMatchObject({ status: 409 });
  await moveCohort(db, leader.access, cohort.id, { version: 4, lifecycle: "ARCHIVED" }, id());
  await expect(attach(db, leader.access, cohort.id, { revisionId: second.id }, id())).rejects.toMatchObject({ status: 409 });
  await expect(getSession(db, member.access, session.id)).resolves.toMatchObject({ id: session.id });
});
