import { z } from "zod";
import { filePurpose, fileResource } from "@/server/db/schema";

export const allocateInput = z.strictObject({
  purpose: z.enum(filePurpose.enumValues),
  intendedResourceType: z.enum(fileResource.enumValues),
  intendedResourceId: z.uuid(),
  originalName: z.string().trim().min(1).max(300),
  mimeType: z.enum(["application/pdf", "image/png", "image/jpeg"]),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
});

export function storedFilename(filename: string, mimeType: string) {
  const extensions: Record<string, string[]> = { "application/pdf": ["pdf"], "image/png": ["png"], "image/jpeg": ["jpg", "jpeg"] };
  const ext = filename.split(".").at(-1)?.toLowerCase();
  if (!ext || !filename.includes(".") || !extensions[mimeType]?.includes(ext)) return null;
  const base = filename.split(/[\\/]/).at(-1)!.slice(0, -(ext.length + 1)).normalize("NFKC")
    .replace(/[^\p{L}\p{N} _-]/gu, "_").trim().slice(0, 100) || "file";
  return `${base}.${ext}`;
}
