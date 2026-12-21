import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as s from "@/server/db/schema";
import type { PrivateStorage } from "@/server/integrations/storage/private-blob";
import { dispatchQueuedJob } from "@/server/jobs/drain";
import { createCohort, createSemester, moveCohort } from "@/server/modules/admissions/cohorts";
import { directEnrol } from "@/server/modules/admissions/enrolments";
import { attach, updateSession } from "@/server/modules/curriculum/sessions";
import { createRoadmap, publishRevision, updateRevision } from "@/server/modules/curriculum/roadmaps";
import { cleanupFile, scanFile } from "@/server/modules/files/jobs";
import { allocateFile, completeUpload, deleteFile, fileCleanupJob, fileScanJob, getFile, issueUpload, visibleFile } from "@/server/modules/files/service";
import { ownAttendance, recordAttendance, roster } from "@/server/modules/reports/attendance";
import { exportReports } from "@/server/modules/reports/export";
import { richDocument } from "@/server/modules/reports/rich-text";
import { changeReport, createReport, createReportDraft, getReport, getReportRevision, listReports, publishReport, updateReportRevision } from "@/server/modules/reports/service";
import { bootstrapLeader } from "@/server/modules/members/service";
import type { RichDocument } from "@/shared/contracts/rich-text";
import { testDatabase, testIdentity } from "./support/database";

let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let student: Awaited<ReturnType<typeof testIdentity>>;
let second: Awaited<ReturnType<typeof testIdentity>>;
let outside: Awaited<ReturnType<typeof testIdentity>>;
let cohort: string;
let session: string;
const id = randomUUID;
const sample: RichDocument = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Notes: café & <sample>." }] }] };
const samplePng = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1]);

beforeAll(async () => {
  database = await testDatabase();
  const { db } = database;
  [leader, student, second, outside] = await Promise.all(Array.from({ length: 4 }, () => testIdentity(db)));
  await bootstrapLeader(db, leader.user.id, id());
  const semester = await createSemester(db, leader.access, {
    name: "Reporting Term", slug: "reporting-term", startDate: "2027-01-01", endDate: "2027-04-30",
  }, id());
  const created = await createCohort(db, leader.access, {
    semesterId: semester.id, name: "Reporting Cohort", slug: "reporting-cohort", description: "Details", registrationEnabled: false,
    registrationOpensAt: new Date("2027-01-01"), registrationClosesAt: new Date("2027-01-02"),
    startsAt: new Date("2027-01-03"), endsAt: new Date("2027-04-01"),
  }, id());
  cohort = created.id;
  await moveCohort(db, leader.access, cohort, { lifecycle: "UPCOMING", version: 1 }, id());
  await db.insert(s.clubMemberships).values([student, second, outside].map(({ user }) => ({ userId: user.id, changedByUserId: leader.user.id })));
  await directEnrol(db, leader.access, cohort, { userId: student.user.id }, id());
  await directEnrol(db, leader.access, cohort, { userId: second.user.id }, id());
  const [track] = await db.select().from(s.tracks).where(eq(s.tracks.slug, "leetcode"));
  const roadmap = await createRoadmap(db, leader.access, { trackId: track.id, slug: "reporting-roadmap", title: "Curriculum", summary: "Some topics" }, id());
  const revision = await updateRevision(db, leader.access, roadmap.draft.id, {
    title: "Curriculum", summary: "Some topics", version: 1, weeks: [{
      weekNumber: 1, title: "Preparation", objectives: ["Prepare"], resources: [],
      templates: [{ position: 1, title: "Workshop", description: "Topic", objectives: ["Learn"] }],
    }],
  }, id());
  const published = await publishRevision(db, leader.access, revision.id, revision.version, id());
  const assigned = await attach(db, leader.access, cohort, {
    revisionId: published.id, sessions: [{
      weekId: published.weeks[0].id, title: "Workshop", description: "Morning session",
      startsAt: new Date("2027-01-06T09:00:00Z"), endsAt: new Date("2027-01-06T11:00:00Z"), location: "https://meeting.example/private",
    }],
  }, id());
  session = assigned.sessions[0].id;
  await updateSession(db, leader.access, session, { version: 1, visibility: "PUBLISHED" }, id());
});

afterAll(async () => database?.close());

async function reportFixture(title = "Draft Title") {
  return createReport(database.db, leader.access, {
    kind: "GENERAL", cohortId: cohort, visibility: "COHORT", title, summary: "Summary", contentJson: sample,
  }, id());
}

const imageInput = (reportId: string) => ({
  purpose: "REPORT_IMAGE" as const, intendedResourceType: "report" as const, intendedResourceId: reportId,
  originalName: "../figure.png", mimeType: "image/png" as const, sizeBytes: samplePng.length,
});

async function imageFixture(reportId: string) {
  const file = await allocateFile(database.db, leader.access, imageInput(reportId), id());
  await issueUpload(database.db, leader.access, file.id, file.upload.pathname);
  return file;
}

function storage(bytes: Uint8Array = samplePng): PrivateStorage {
  return {
    read: vi.fn(async () => ({ mimeType: "image/png", size: bytes.length, stream: new ReadableStream({
      start(controller) { controller.enqueue(bytes); controller.close(); },
    }) })),
    remove: vi.fn(async () => {}),
  };
}

it("validates rich-text shape, bounds and links", () => {
  expect(richDocument.safeParse(sample).success).toBe(true);
  for (const value of [
    { type: "doc", content: [{ type: "iframe", attrs: { src: "https://example.com/" } }] },
    { type: "doc", content: [{ type: "image", attrs: { src: "https://example.com/" } }] },
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Link", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }] },
    { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x".repeat(66_000) }] }] },
  ]) expect(richDocument.safeParse(value).success).toBe(false);
});

it("restricts upload grants, validates metadata and prevents unscanned or expired files from becoming attachments", async () => {
  const { db } = database;
  const report = await reportFixture();
  await expect(allocateFile(db, student.access, imageInput(report.id), id())).rejects.toMatchObject({ status: 403 });
  await expect(allocateFile(db, leader.access, imageInput(id()), id())).rejects.toMatchObject({ status: 404 });
  await expect(allocateFile(db, leader.access, { ...imageInput(report.id), originalName: "bad.svg" }, id())).rejects.toMatchObject({ status: 422 });
  const file = await allocateFile(db, leader.access, imageInput(report.id), id());
  expect(file.originalName).toBe("figure.png");
  await expect(issueUpload(db, leader.access, file.id, "attacker/path.png")).rejects.toMatchObject({ status: 404 });
  await issueUpload(db, leader.access, file.id, file.upload.pathname);
  await expect(issueUpload(db, leader.access, file.id, file.upload.pathname)).rejects.toMatchObject({ status: 409 });
  await completeUpload(db, file.id, { pathname: "wrong-key", contentType: "image/png" });
  expect((await getFile(db, leader.access, file.id)).state).toBe("ALLOCATED");
  await completeUpload(db, file.id, { pathname: file.upload.pathname, contentType: "image/png" });
  await completeUpload(db, file.id, { pathname: file.upload.pathname, contentType: "image/png" });
  expect((await getFile(db, leader.access, file.id)).state).toBe("QUARANTINED");
  expect(await db.select().from(s.outboxJobs).where(eq(s.outboxJobs.dedupeKey, `file-scan-${file.id}`))).toHaveLength(1);
  await expect(updateReportRevision(db, leader.access, report.draft.revisionId, {
    title: "Premature", summary: "Pending", contentJson: sample, fileIds: [file.id], version: 1,
  }, id())).rejects.toMatchObject({ status: 422 });
  const invalid = storage(Uint8Array.from(samplePng, () => 0));
  const scan = vi.fn(async () => "clean" as const);
  await dispatchQueuedJob(db, new Map([[fileScanJob, (job, signal) => scanFile(db, job, signal, invalid, scan)]]),
    fileScanJob, `file-scan-${file.id}`);
  expect(scan).not.toHaveBeenCalled();
  expect((await getFile(db, leader.access, file.id)).state).toBe("REJECTED");
  await expect(visibleFile(db, student.access, file.id)).rejects.toMatchObject({ status: 404 });

  const expired = await imageFixture(report.id);
  await db.update(s.files).set({ expiresAt: new Date(0) }).where(eq(s.files.id, expired.id));
  await completeUpload(db, expired.id, { pathname: expired.upload.pathname, contentType: "image/png" });
  expect((await getFile(db, leader.access, expired.id)).state).toBe("ALLOCATED");
  await db.update(s.outboxJobs).set({ availableAt: new Date(0) }).where(eq(s.outboxJobs.dedupeKey, `file-expiry-${expired.id}`));
  await dispatchQueuedJob(db, new Map([[fileCleanupJob, (job, signal) => cleanupFile(db, job, signal, invalid)]]),
    fileCleanupJob, `file-expiry-${expired.id}`);
  await expect(getFile(db, leader.access, expired.id)).rejects.toMatchObject({ status: 404 });
  expect(invalid.remove).toHaveBeenCalledWith(expired.upload.pathname, expect.any(AbortSignal));
});

it("freezes published reports, serves only current published attachments and keeps peer cohorts out", async () => {
  const { db } = database;
  const report = await reportFixture("Report version one");
  const file = await imageFixture(report.id);
  await completeUpload(db, file.id, { pathname: file.upload.pathname, contentType: "image/png" });
  await dispatchQueuedJob(db, new Map([[fileScanJob, (job, signal) => scanFile(db, job, signal, storage(), async () => "clean")]]),
    fileScanJob, `file-scan-${file.id}`);
  expect((await getFile(db, leader.access, file.id)).state).toBe("READY");
  const mixed: RichDocument = { type: "doc", content: [...sample.content, { type: "image", attrs: { fileId: file.id, alt: "Café image" } }] };
  await updateReportRevision(db, leader.access, report.draft.revisionId, {
    version: 1, title: "Report version one", summary: "Summary", contentJson: mixed,
  }, id());
  await expect(getReport(db, student.access, report.id)).rejects.toMatchObject({ status: 404 });
  await expect(getFile(db, student.access, file.id)).rejects.toMatchObject({ status: 404 });
  await publishReport(db, leader.access, report.draft.revisionId, 2, id());
  expect(await getReport(db, student.access, report.id)).toMatchObject({ revision: { files: [{ id: file.id }] } });
  expect(await getFile(db, student.access, file.id)).toMatchObject({ state: "READY" });
  await expect(getReport(db, outside.access, report.id)).rejects.toMatchObject({ status: 404 });
  await expect(getFile(db, outside.access, file.id)).rejects.toMatchObject({ status: 404 });
  await expect(getReportRevision(db, student.access, report.draft.revisionId)).rejects.toMatchObject({ status: 403 });
  const draft = await createReportDraft(db, leader.access, report.id, id());
  await updateReportRevision(db, leader.access, draft.revisionId, {
    version: 1, title: "PRIVATE DRAFT", summary: "Draft summary", contentJson: sample,
  }, id());
  const list = await listReports(db, student.access, { limit: 25, cohortId: cohort });
  expect(JSON.stringify(list)).not.toContain("PRIVATE DRAFT");
  expect(list.data.some(({ id }) => id === report.id)).toBe(true);
  await publishReport(db, leader.access, draft.revisionId, 2, id());
  await expect(getFile(db, student.access, file.id)).rejects.toMatchObject({ status: 404 });
  await expect(deleteFile(db, leader.access, file.id, id())).rejects.toMatchObject({ status: 409 });
  await changeReport(db, leader.access, report.id, { version: 3, operation: "unpublish" }, id());
  await expect(getReport(db, student.access, report.id)).rejects.toMatchObject({ status: 404 });
});

it("records roster attendance atomically and exports actual totals and selected report content", async () => {
  const { db } = database;
  const before = await roster(db, leader.access, session, { limit: 10 });
  expect(before.data).toHaveLength(2);
  expect(before.data.every((row) => row.attendance === null)).toBe(true);
  await expect(recordAttendance(db, leader.access, session, { records: [
    { userId: student.user.id, status: "PRESENT" }, { userId: outside.user.id, status: "ABSENT" },
  ] }, id())).rejects.toMatchObject({ status: 422 });
  await recordAttendance(db, leader.access, session, { records: [{ userId: student.user.id, status: "PRESENT" }] }, id());
  await expect(recordAttendance(db, leader.access, session, { records: [{ userId: student.user.id, status: "LATE" }] }, id()))
    .rejects.toMatchObject({ status: 409 });
  await recordAttendance(db, leader.access, session, { records: [{ userId: student.user.id, status: "LATE", version: 1 }] }, id());
  expect((await ownAttendance(db, student.access, { limit: 10 })).data).toMatchObject([{ status: "LATE" }]);
  expect((await ownAttendance(db, second.access, { limit: 10 })).data).toEqual([]);
  expect(await db.select().from(s.attendance).where(and(eq(s.attendance.sessionId, session), eq(s.attendance.userId, student.user.id)))).toHaveLength(1);

  const contentJson: RichDocument = {
    ...sample, content: [...sample.content, ...Array.from({ length: 65 }, (_, index) => ({
      type: "paragraph" as const, content: [{ type: "text" as const, text: `Section ${index}: ${"Extended notes. ".repeat(22)}` }],
    }))],
  };
  const report = await createReport(db, leader.access, {
    kind: "SESSION", sessionId: session, visibility: "CLUB", title: "Résumé & notes", summary: "Summary", contentJson,
  }, id());
  await publishReport(db, leader.access, report.draft.revisionId, 1, id());
  const mdResponse = await exportReports(db, leader.access, { format: "md", includeAttendance: true }, { id: report.id });
  const md = await mdResponse.text();
  expect(md).toContain("Résumé & notes");
  expect(md).toContain("1 late");
  expect(md).toContain("0 absent");
  expect(md).toContain("\\<sample\\>");
  expect(md).not.toContain("meeting.example");
  const pdf = await exportReports(db, leader.access, { format: "pdf", includeAttendance: true }, { id: report.id, revisionId: report.draft.revisionId });
  const bytes = Buffer.from(await pdf.arrayBuffer()).toString("latin1");
  expect(bytes.startsWith("%PDF-")).toBe(true);
  expect((bytes.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  await expect(exportReports(db, student.access, { format: "md", includeAttendance: false }, { id: report.id })).rejects.toMatchObject({ status: 403 });
});

it("rejects combined exports over twenty published reports", async () => {
  const { db } = database;
  await db.transaction(async (tx) => {
    const reports = await tx.insert(s.reports).values(Array.from({ length: 21 }, () => ({
      kind: "GENERAL" as const, visibility: "LEADERS" as const, authorUserId: leader.user.id, cohortId: cohort,
    }))).returning({ id: s.reports.id });
    const revisions = await tx.insert(s.reportRevisions).values(reports.map(({ id }) => ({
      reportId: id, revisionNumber: 1, state: "PUBLISHED" as const, title: "Batch fixture", summary: "Summary",
      contentJson: sample, authoredByUserId: leader.user.id, publishedAt: new Date(),
    }))).returning({ id: s.reportRevisions.id, reportId: s.reportRevisions.reportId });
    for (const revision of revisions) await tx.update(s.reports).set({ currentPublishedRevisionId: revision.id })
      .where(eq(s.reports.id, revision.reportId));
  });
  await expect(exportReports(db, leader.access, { format: "md", cohortId: cohort, includeAttendance: false }))
    .rejects.toMatchObject({ status: 422 });
});
