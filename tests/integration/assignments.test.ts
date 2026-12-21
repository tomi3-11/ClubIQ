import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { dispatchQueuedJob } from "@/server/jobs/drain";
import { cohortProgress, ownProgress } from "@/server/modules/assignments/progress";
import {
  cloneAssignmentDraft, createAssignment, getAssignment, listAssignments, publishAssignment, transitionAssignment,
  updateAssignment, updateAssignmentRevision,
} from "@/server/modules/assignments/service";
import { createSubmission, finalizeSubmission, getSubmission, listSubmissions, reviewSubmission, updateSubmission } from "@/server/modules/assignments/submissions";
import { scanFile } from "@/server/modules/files/jobs";
import { allocateFile, completeUpload, fileScanJob, issueUpload, visibleFile } from "@/server/modules/files/service";
import { bootstrapLeader } from "@/server/modules/members/service";
import type { RichDocument } from "@/shared/contracts/rich-text";
import { testDatabase, testIdentity } from "./support/database";

let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let student: Awaited<ReturnType<typeof testIdentity>>;
let peer: Awaited<ReturnType<typeof testIdentity>>;
let outsider: Awaited<ReturnType<typeof testIdentity>>;
let cohort: string;
let session: string;
const id = randomUUID;
const instructions: RichDocument = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Write a reflection." }] }] };

beforeAll(async () => {
  database = await testDatabase();
  const { db } = database;
  [leader, student, peer, outsider] = await Promise.all(Array.from({ length: 4 }, () => testIdentity(db)));
  await bootstrapLeader(db, leader.user.id, id());
  await db.insert(s.clubMemberships).values([student, peer, outsider].map(({ user }) => ({ userId: user.id, changedByUserId: leader.user.id })));
  const [semester] = await db.insert(s.semesters).values({
    name: "West Semester", slug: "west-semester", startDate: "2027-01-01", endDate: "2027-04-01",
  }).returning();
  const [created] = await db.insert(s.cohorts).values({
    semesterId: semester.id, name: "West Cohort", slug: "west-cohort", publicDescription: "A cohort",
    lifecycle: "ACTIVE", publishedAt: new Date(), registrationOpensAt: new Date("2027-01-01"),
    registrationClosesAt: new Date("2027-01-03"), startsAt: new Date("2027-01-04"), endsAt: new Date("2027-04-01"),
  }).returning();
  cohort = created.id;
  await db.insert(s.cohortEnrolments).values([student, peer].map(({ user }) => ({
    userId: user.id, cohortId: cohort, createdByUserId: leader.user.id,
  })));
  const [track] = await db.select().from(s.tracks).where(eq(s.tracks.slug, "app-factory"));
  const [roadmap] = await db.insert(s.roadmaps).values({ trackId: track.id, slug: "work-roadmap", title: "Assignments", summary: "Work" }).returning();
  const [revision] = await db.insert(s.roadmapRevisions).values({
    roadmapId: roadmap.id, status: "PUBLISHED", revisionNumber: 1, title: "Assignments", summary: "Work",
    publishedAt: new Date(), publishedByUserId: leader.user.id,
  }).returning();
  const [week] = await db.insert(s.roadmapWeeks).values({ revisionId: revision.id, weekNumber: 1, title: "Week one", objectives: [], resources: [] }).returning();
  const [pin] = await db.insert(s.cohortRoadmaps).values({
    cohortId: cohort, trackId: track.id, roadmapId: roadmap.id, revisionId: revision.id, assignedByUserId: leader.user.id,
  }).returning();
  const [meeting] = await db.insert(s.clubSessions).values({
    cohortRoadmapId: pin.id, revisionId: revision.id, weekId: week.id, title: "Meeting", description: "Week one",
    startsAt: new Date("2027-01-08T09:00Z"), endsAt: new Date("2027-01-08T10:00Z"), visibility: "PUBLISHED",
  }).returning();
  session = meeting.id;
});

afterAll(async () => database?.close());

function draftAssignment(options: { required?: s.Deliverable[]; dueAt?: Date; publishAt?: Date; allowLate?: boolean; maxAttempts?: number } = {}) {
  const { required, ...schedule } = options;
  return createAssignment(database.db, leader.access, session, {
    title: "Reflection", allowLate: false, ...schedule,
    revision: { kind: "REPORT", instructionsJson: instructions, allowedLanguages: [], starterSources: {}, publicExamples: [],
      requiredDeliverables: required ?? ["text"], maxScore: 10 },
  }, id());
}

it("keeps draft and future assignments private and uses the actual cohort and track", async () => {
  const { db } = database;
  const draft = await draftAssignment({ publishAt: new Date(Date.now() + 3600_000) });
  await expect(getAssignment(db, student.access, draft.id)).rejects.toMatchObject({ status: 404 });
  await publishAssignment(db, leader.access, draft.draft.id, 1, id());
  await expect(getAssignment(db, student.access, draft.id)).rejects.toMatchObject({ status: 404 });
  const released = await draftAssignment();
  await publishAssignment(db, leader.access, released.draft.id, 1, id());
  expect(await listAssignments(db, student.access, cohort, { limit: 20, week: 1, track: "app-factory" }))
    .toMatchObject({ data: [{ id: released.id }] });
  expect((await listAssignments(db, student.access, cohort, { limit: 20, track: "leetcode" })).data).toEqual([]);
  await expect(getAssignment(db, outsider.access, released.id)).rejects.toMatchObject({ status: 404 });
  await db.update(s.clubSessions).set({ visibility: "DRAFT" }).where(eq(s.clubSessions.id, session));
  try {
    await expect(getAssignment(db, student.access, released.id)).rejects.toMatchObject({ status: 404 });
  } finally {
    await db.update(s.clubSessions).set({ visibility: "PUBLISHED" }).where(eq(s.clubSessions.id, session));
  }
});

it("keeps a draft private and refreshes explicitly before finalizing against revised instructions", async () => {
  const { db } = database;
  const draft = await draftAssignment();
  await publishAssignment(db, leader.access, draft.draft.id, 1, id());
  const created = await createSubmission(db, student.access, draft.id, {}, id());
  const text = await updateSubmission(db, student.access, created.data.id, { version: 1, writtenResponse: "My own writing." });
  await expect(getSubmission(db, peer.access, text.id)).rejects.toMatchObject({ status: 404 });
  await expect(updateSubmission(db, leader.access, text.id, { version: 2, writtenResponse: "Impersonation." })).rejects.toMatchObject({ status: 404 });
  await expect(listSubmissions(db, peer.access, draft.id, { limit: 10 })).resolves.toMatchObject({ data: [] });
  const next = await cloneAssignmentDraft(db, leader.access, draft.id, id());
  const edit = await updateAssignmentRevision(db, leader.access, next.id, {
    version: 1, kind: "REPORT", title: "New instructions", instructionsJson: instructions, maxScore: 10,
    allowedLanguages: [], starterSources: {}, publicExamples: [], requiredDeliverables: ["text"],
  }, id());
  await publishAssignment(db, leader.access, next.id, edit.version, id());
  await expect(finalizeSubmission(db, student.access, text.id, 2, "older-version", id())).rejects.toMatchObject({ status: 409 });
  const refreshed = await createSubmission(db, student.access, draft.id, { refreshRevision: true }, id());
  expect(refreshed.data).toMatchObject({ id: text.id, revisionId: next.id, writtenResponse: "My own writing." });
  await expect(finalizeSubmission(db, student.access, text.id, refreshed.data.version, "updated", id())).resolves.toMatchObject({
    data: { status: "REVIEW_PENDING" },
  });
  const later = await cloneAssignmentDraft(db, leader.access, draft.id, id());
  await expect(publishAssignment(db, leader.access, later.id, 1, id())).rejects.toMatchObject({ status: 409 });
});

it("validates PDF ownership and finalizes exactly once across retries", async () => {
  const { db } = database;
  const draft = await draftAssignment({ required: ["text", "pdf"], maxAttempts: 1 });
  await publishAssignment(db, leader.access, draft.draft.id, 1, id());
  const current = (await createSubmission(db, student.access, draft.id, {}, id())).data;
  const foreign = (await createSubmission(db, peer.access, draft.id, {}, id())).data;
  const bytes = new TextEncoder().encode("%PDF-test");
  const input = {
    purpose: "STUDENT_REPORT" as const, intendedResourceType: "submission" as const, intendedResourceId: current.id,
    mimeType: "application/pdf" as const, originalName: "reflection.pdf", sizeBytes: bytes.length,
  };
  await expect(allocateFile(db, peer.access, input, id())).rejects.toMatchObject({ status: 404 });
  const file = await allocateFile(db, student.access, input, id());
  await issueUpload(db, student.access, file.id, file.upload.pathname);
  await completeUpload(db, file.id, { pathname: file.upload.pathname, contentType: input.mimeType });
  await expect(updateSubmission(db, student.access, current.id, { version: 1, fileIds: [file.id] })).rejects.toMatchObject({ status: 422 });
  await dispatchQueuedJob(db, new Map([[fileScanJob, (job, signal) => scanFile(db, job, signal, {
    read: async () => ({ mimeType: input.mimeType, size: bytes.length, stream: new ReadableStream({
      start(controller) { controller.enqueue(bytes); controller.close(); },
    }) }), remove: async () => {},
  }, async () => "clean")]]), fileScanJob, `file-scan-${file.id}`);
  await expect(visibleFile(db, peer.access, file.id)).rejects.toMatchObject({ status: 404 });
  await expect(updateSubmission(db, peer.access, foreign.id, { version: 1, fileIds: [file.id] })).rejects.toMatchObject({ status: 422 });
  const saved = await updateSubmission(db, student.access, current.id, {
    version: 1, writtenResponse: "Student reflection", fileIds: [file.id],
  });
  const finals = await Promise.all(Array.from({ length: 6 }, () =>
    finalizeSubmission(db, student.access, current.id, saved.version, "submit-once", id())));
  expect(finals.filter((result) => !result.replayed)).toHaveLength(1);
  expect(finals.every(({ data }) => data.id === current.id && data.attemptNumber === 1)).toBe(true);
  await expect(createSubmission(db, student.access, draft.id, {}, id())).rejects.toMatchObject({ status: 409 });
  await expect(updateSubmission(db, student.access, current.id, { version: 3, writtenResponse: "Changed final." })).rejects.toMatchObject({ status: 409 });
  await expect(visibleFile(db, leader.access, file.id)).resolves.toMatchObject({ state: "READY" });
});

it("enforces deadlines and records immutable manual grades visible to the owner", async () => {
  const { db } = database;
  const draft = await draftAssignment({ allowLate: false });
  await publishAssignment(db, leader.access, draft.draft.id, 1, id());
  const row = (await createSubmission(db, student.access, draft.id, {}, id())).data;
  await updateSubmission(db, student.access, row.id, { version: 1, writtenResponse: "A report." });
  await db.update(s.assignments).set({ publishAt: new Date(0), dueAt: new Date(1000) }).where(eq(s.assignments.id, draft.id));
  await expect(finalizeSubmission(db, student.access, row.id, 2, "past-deadline", id())).rejects.toMatchObject({ status: 409 });
  await updateAssignment(db, leader.access, draft.id, { allowLate: true, version: 2 }, id());
  const { data } = await finalizeSubmission(db, student.access, row.id, 2, "past-deadline", id());
  expect(data.isLate).toBe(true);
  await expect(reviewSubmission(db, peer.access, row.id, { score: 8, feedback: "Good", version: 3 }, id())).rejects.toMatchObject({ status: 403 });
  await expect(reviewSubmission(db, leader.access, row.id, { score: 11, feedback: "Too many points", version: 3 }, id())).rejects.toMatchObject({ status: 422 });
  await reviewSubmission(db, leader.access, row.id, { score: 8, feedback: "Good work", version: 3 }, id());
  await expect(reviewSubmission(db, leader.access, row.id, { score: 9, feedback: "Improved", version: 4 }, id())).rejects.toMatchObject({ status: 422 });
  await reviewSubmission(db, leader.access, row.id, { score: 9, feedback: "Improved", overrideReason: "Corrected rubric calculation", version: 4 }, id());
  expect(await getSubmission(db, student.access, row.id)).toMatchObject({ finalScore: 9, feedback: "Improved" });
  expect(await db.select().from(s.submissionReviews).where(eq(s.submissionReviews.submissionId, row.id))).toHaveLength(2);
  expect((await ownProgress(db, student.access, cohort, { limit: 50 })).data.find(({ assignmentId }) => assignmentId === draft.id))
    .toMatchObject({ status: "GRADED", bestScore: 9 });
  expect((await cohortProgress(db, leader.access, cohort, { limit: 10 })).data.find(({ userId }) => userId === student.user.id))
    .toMatchObject({ graded: 1 });
  await transitionAssignment(db, leader.access, draft.id, { lifecycle: "CLOSED", version: 3 }, id());
  await expect(createSubmission(db, student.access, draft.id, {}, id())).rejects.toMatchObject({ status: 409 });
});

it("keeps code publication closed until the real evaluator is integrated", async () => {
  const { db } = database;
  const work = await createAssignment(db, leader.access, session, {
    title: "Code draft", allowLate: false, revision: { kind: "CODE", instructionsJson: instructions,
      maxScore: 10, allowedLanguages: ["javascript"], starterSources: { javascript: "console.log(1)" }, publicExamples: [], requiredDeliverables: ["code"] },
  }, id());
  await expect(publishAssignment(db, leader.access, work.draft.id, 1, id())).rejects.toMatchObject({ status: 503 });
  await expect(getAssignment(db, student.access, work.id)).rejects.toMatchObject({ status: 404 });
});
