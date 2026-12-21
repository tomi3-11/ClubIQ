import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { dispatchQueuedJob } from "@/server/jobs/drain";
import { scanFile } from "@/server/modules/files/jobs";
import { allocateFile, completeUpload, deleteFile, fileScanJob, issueUpload, visibleFile } from "@/server/modules/files/service";
import { bootstrapLeader } from "@/server/modules/members/service";
import {
  appendDocument, createContract, createPartner, documentVersions, getContract, getPartner,
  listContracts, listPartners, updateContract, updatePartner,
} from "@/server/modules/partners/registry";
import { newPartner } from "@/server/modules/partners/input";
import { testDatabase, testIdentity } from "./support/database";

let database: Awaited<ReturnType<typeof testDatabase>>;
let leader: Awaited<ReturnType<typeof testIdentity>>;
let member: Awaited<ReturnType<typeof testIdentity>>;
let secondLeader: Awaited<ReturnType<typeof testIdentity>>;
const id = randomUUID;

beforeAll(async () => {
  database = await testDatabase();
  const { db } = database;
  [leader, member, secondLeader] = await Promise.all(Array.from({ length: 3 }, () => testIdentity(db)));
  await bootstrapLeader(db, leader.user.id, id());
  await db.insert(s.clubMemberships).values([
    { userId: member.user.id, changedByUserId: leader.user.id },
    { userId: secondLeader.user.id, changedByUserId: leader.user.id, role: "LEADER" },
  ]);
  await db.update(s.sessions).set({ authenticatedAt: null }).where(eq(s.sessions.userId, secondLeader.user.id));
});
afterAll(async () => database?.close());

const org = (name: string) => ({ name, status: "ACTIVE" as const, contactName: "Private Contact",
  contactEmail: "private.contact@example.com", notes: "Sensitive partner discussion", websiteUrl: "https://example.com" });

it("limits partner records to leaders and warns without preventing duplicates", async () => {
  const { db } = database;
  const original = await createPartner(db, leader.access, org("Example Partner"), id());
  expect(original.possibleDuplicate).toBe(false);
  const duplicate = await createPartner(db, leader.access, org("example partner"), id());
  expect(duplicate.possibleDuplicate).toBe(true);
  expect(original.data.id).not.toBe(duplicate.data.id);
  await expect(updatePartner(db, leader.access, original.data.id, { status: "INACTIVE", version: 1 }, id()))
    .resolves.toMatchObject({ data: { status: "INACTIVE", version: 2 } });
  await expect(updatePartner(db, leader.access, original.data.id, { status: "ACTIVE", version: 1 }, id())).rejects.toMatchObject({ status: 409 });
  expect((await listPartners(db, leader.access, { limit: 5, search: "EXAMPLE partner", status: "INACTIVE" }, id())).data)
    .toMatchObject([{ id: original.data.id }]);
  await expect(listPartners(db, member.access, { limit: 10 }, id())).rejects.toMatchObject({ status: 403 });
  await expect(getPartner(db, member.access, original.data.id, id())).rejects.toMatchObject({ status: 403 });
  expect(newPartner.safeParse({ ...org("An organisation"), websiteUrl: "http://example.com" }).success).toBe(false);
});

it("checks contract dates, derives expiry filters and requires recent proof for archive and reclassification", async () => {
  const { db } = database;
  const partner = (await createPartner(db, leader.access, org("Contracts Partner"), id())).data;
  await expect(createContract(db, leader.access, partner.id, {
    title: "Wrong dates", status: "DRAFT", effectiveOn: "2027-06-01", expiresOn: "2027-05-01",
  }, id())).rejects.toMatchObject({ status: 422 });
  await expect(createContract(db, leader.access, partner.id, {
    title: "Invalid owner", status: "DRAFT", ownerUserId: member.user.id,
  }, id())).rejects.toMatchObject({ status: 422 });
  const [dates] = (await db.execute<{ due: string; old: string }>(
    sql`select ((statement_timestamp() at time zone 'Africa/Nairobi')::date + 7)::text as due, '2020-01-01' as old`,
  )).rows;
  const due = await createContract(db, leader.access, partner.id, { title: "Renewal this month", status: "ACTIVE",
    expiresOn: dates.due, ownerUserId: leader.user.id, renewalNote: "Private renewal discussion" }, id());
  const old = await createContract(db, leader.access, partner.id, { title: "Historic", status: "ACTIVE", expiresOn: dates.old }, id());
  expect((await listContracts(db, leader.access, partner.id, { limit: 5, isExpired: true }, id())).data).toMatchObject([{ id: old.id }]);
  expect((await listContracts(db, leader.access, partner.id, { limit: 5, expiryDueSoon: true }, id())).data).toMatchObject([{ id: due.id }]);
  await expect(getContract(db, member.access, due.id, id())).rejects.toMatchObject({ status: 403 });
  await expect(updateContract(db, secondLeader.access, due.id, { version: 1, status: "TERMINATED" }, id())).rejects.toMatchObject({ status: 403 });
  await expect(updateContract(db, secondLeader.access, due.id, { version: 1 }, id(), true)).rejects.toMatchObject({ status: 403 });
  await expect(updateContract(db, leader.access, due.id, { version: 1, status: "TERMINATED" }, id())).resolves.toMatchObject({ version: 2 });
  await expect(updateContract(db, leader.access, due.id, { version: 1 }, id(), true)).rejects.toMatchObject({ status: 409 });
});

it("binds PDF uploads, retains prior document versions after archive, and audits access without content", async () => {
  const { db } = database;
  const partner = (await createPartner(db, leader.access, org("Versioned Documents"), id())).data;
  const contract = await createContract(db, leader.access, partner.id, { title: "Agreement", status: "DRAFT" }, id());
  const other = await createContract(db, leader.access, partner.id, { title: "Other Agreement", status: "DRAFT" }, id());
  const bytes = new TextEncoder().encode("%PDF-private-test-contents");
  const pdf = { purpose: "CONTRACT_PDF" as const, intendedResourceType: "contract" as const, intendedResourceId: contract.id,
    originalName: "agreement.pdf", mimeType: "application/pdf" as const, sizeBytes: bytes.length };
  await expect(allocateFile(db, member.access, pdf, id())).rejects.toMatchObject({ status: 403 });

  async function stored() {
    const file = await allocateFile(db, leader.access, pdf, id());
    await issueUpload(db, leader.access, file.id, file.upload.pathname);
    await completeUpload(db, file.id, { pathname: file.upload.pathname, contentType: "application/pdf" });
    await dispatchQueuedJob(db, new Map([[fileScanJob, (job, signal) => scanFile(db, job, signal, {
      read: async () => ({
        size: bytes.length, mimeType: "application/pdf", stream: new ReadableStream({
          start(controller) { controller.enqueue(bytes); controller.close(); },
        }),
      }), remove: async () => {},
    }, async () => "clean")]]), fileScanJob, `file-scan-${file.id}`);
    return file;
  }

  const first = await stored();
  await expect(appendDocument(db, leader.access, other.id, { fileId: first.id, version: 1 }, id())).rejects.toMatchObject({ status: 422 });
  await expect(appendDocument(db, secondLeader.access, contract.id, { fileId: first.id, version: 1 }, id())).rejects.toMatchObject({ status: 422 });
  await expect(appendDocument(db, leader.access, contract.id, { fileId: first.id, version: 1 }, id()))
    .resolves.toMatchObject({ fileId: first.id, revisionNumber: 1, contractVersion: 2 });
  await expect(visibleFile(db, member.access, first.id, id(), true)).rejects.toMatchObject({ status: 404 });
  await expect(documentVersions(db, member.access, contract.id, { limit: 10 }, id())).rejects.toMatchObject({ status: 403 });
  const second = await stored();
  await expect(appendDocument(db, leader.access, contract.id, { fileId: second.id, version: 2 }, id()))
    .resolves.toMatchObject({ fileId: second.id, revisionNumber: 2, contractVersion: 3 });
  await updatePartner(db, leader.access, partner.id, { version: 1 }, id(), true);
  await updateContract(db, leader.access, contract.id, { version: 3 }, id(), true);
  await expect(documentVersions(db, leader.access, contract.id, { limit: 10 }, id())).resolves.toMatchObject({
    data: [{ fileId: second.id, revisionNumber: 2 }, { fileId: first.id, revisionNumber: 1 }],
  });
  await expect(deleteFile(db, leader.access, first.id, id())).rejects.toMatchObject({ status: 409 });
  await expect(visibleFile(db, secondLeader.access, first.id, id(), true)).resolves.toMatchObject({ id: first.id, state: "READY" });
  const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.resourceId, first.id), eq(s.auditEvents.action, "contract.file_download")));
  expect(audit).toHaveLength(1);
  expect(audit[0].safeMetadata).toEqual({ contractId: contract.id });
  expect(JSON.stringify(audit)).not.toContain(first.upload.pathname);
  expect(JSON.stringify(audit)).not.toContain("private-test-contents");
});
