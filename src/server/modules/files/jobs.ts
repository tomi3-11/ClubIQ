import "server-only";
import { createHash } from "node:crypto";
import { and, eq, exists, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db";
import { contractDocuments, files, outboxJobs, reportRevisionFiles, submissionFiles } from "@/server/db/schema";
import type { PrivateStorage, Scanner, StoredBlob } from "@/server/integrations/storage/private-blob";
import { currentLease, type JobClaim } from "@/server/jobs/outbox";
import { databaseNow } from "@/server/modules/admissions/cohorts";

const payload = z.strictObject({ id: z.uuid() });

export function mediaSignature(bytes: Uint8Array, type: string) {
  const candidates: Record<string, number[]> = {
    "image/jpeg": [0xff, 0xd8, 0xff],
    "image/png": [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    "application/pdf": [0x25, 0x50, 0x44, 0x46, 0x2d],
  };
  return candidates[type]?.every((byte, index) => bytes[index] === byte) ?? false;
}

async function boundedBytes(blob: StoredBlob, expected: number) {
  const buffer = new Uint8Array(expected);
  const reader = blob.stream.getReader();
  let offset = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (offset + part.value.byteLength > expected) {
        await reader.cancel();
        return null;
      }
      buffer.set(part.value, offset);
      offset += part.value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return offset === expected ? buffer : null;
}

export async function scanFile(db: Database, job: JobClaim, signal: AbortSignal, storage: PrivateStorage, scan: Scanner) {
  const { id } = payload.parse(job.payload);
  const lease = exists(db.select({ id: outboxJobs.id }).from(outboxJobs).where(currentLease(job)));
  const match = and(eq(files.id, id), eq(files.state, "QUARANTINED"), lease);
  const [record] = await db.select().from(files).where(match);
  if (!record) return;
  const blob = await storage.read(record.storageKey, signal);
  if (!blob) throw new Error("Stored file is not yet available.");
  let bytes: Uint8Array<ArrayBuffer> | null = null;
  if (blob.mimeType === record.mimeType && blob.size === record.sizeBytes) bytes = await boundedBytes(blob, record.sizeBytes);
  else await blob.stream.cancel();
  const clean = bytes && mediaSignature(bytes, record.mimeType) && await scan(bytes, record.mimeType, signal) === "clean";
  await db.update(files).set({
    state: clean ? "READY" : "REJECTED", contentHash: clean ? createHash("sha256").update(bytes!).digest("hex") : null,
    version: sql`${files.version} + 1`, updatedAt: databaseNow,
  }).where(match);
}

export async function cleanupFile(db: Database, job: JobClaim, signal: AbortSignal, storage: PrivateStorage) {
  const { id } = payload.parse(job.payload);
  const lease = exists(db.select({ id: outboxJobs.id }).from(outboxJobs).where(currentLease(job)));
  const file = await db.transaction(async (tx) => {
    const [record] = await tx.select().from(files).where(and(eq(files.id, id), lease)).for("no key update");
    if (!record) return;
    const [link] = await tx.select({ id: reportRevisionFiles.revisionId }).from(reportRevisionFiles)
      .where(eq(reportRevisionFiles.fileId, id)).limit(1);
    if (link) return;
    const [submissionLink] = await tx.select({ id: submissionFiles.submissionId }).from(submissionFiles).where(eq(submissionFiles.fileId, id));
    if (submissionLink) return;
    const [contractLink] = await tx.select({ id: contractDocuments.id }).from(contractDocuments).where(eq(contractDocuments.fileId, id));
    if (contractLink) return;
    if (record.state !== "DELETED") {
      await tx.update(files).set({ state: "DELETED", version: record.version + 1, updatedAt: databaseNow }).where(eq(files.id, id));
    }
    return record;
  });
  if (file) await storage.remove(file.storageKey, signal);
}
