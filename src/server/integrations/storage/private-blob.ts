import "server-only";
import { del, get } from "@vercel/blob";
import { z } from "zod";
import { ApiError } from "@/server/http/errors";

export type StoredBlob = { size: number; mimeType: string; stream: ReadableStream<Uint8Array> };
export type PrivateStorage = {
  read: (key: string, signal: AbortSignal) => Promise<StoredBlob | null>;
  remove: (key: string, signal: AbortSignal) => Promise<void>;
};
export type Scanner = (bytes: Uint8Array<ArrayBuffer>, mimeType: string, signal: AbortSignal) => Promise<"clean" | "infected">;

export function privateStorage(token?: string): PrivateStorage {
  if (!token && !process.env.BLOB_STORE_ID) throw new ApiError("UNAVAILABLE", "Private storage is temporarily unavailable.");
  return {
    async read(key, abortSignal) {
      const file = await get(key, { token, access: "private", abortSignal });
      return file?.statusCode === 200 ? { size: file.blob.size, mimeType: file.blob.contentType, stream: file.stream } : null;
    },
    async remove(key, abortSignal) { await del(key, { token, abortSignal }); },
  };
}

const scannerEndpoint = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password && !url.hash && !url.search;
});

export function scannerConfig() {
  const url = scannerEndpoint.safeParse(process.env.FILE_SCAN_URL);
  const token = process.env.FILE_SCAN_TOKEN;
  if (!url.success || !token?.trim() || /\s/.test(token)) {
    throw new ApiError("UNAVAILABLE", "File scanning is temporarily unavailable.");
  }
  return { url: url.data, token };
}

export function remoteScanner(config = scannerConfig()): Scanner {
  return async (bytes, mimeType, signal) => {
    const result = await fetch(config.url, {
      method: "POST", redirect: "error", signal,
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": mimeType },
      body: bytes,
    });
    if (!result.ok || !result.body) throw new Error("Scanner unavailable.");
    const reader = result.body.getReader();
    const parts: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.byteLength;
        if (length > 1024) {
          await reader.cancel();
          throw new Error("Invalid scanner response.");
        }
        parts.push(part.value);
      }
      const verdict = z.strictObject({ verdict: z.enum(["clean", "infected"]) })
        .parse(JSON.parse(Buffer.concat(parts).toString("utf8")));
      return verdict.verdict;
    } finally {
      reader.releaseLock();
    }
  };
}

export function uploadConfiguration() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (process.env.FILE_UPLOADS_ENABLED !== "true" || !token?.trim()) {
    throw new ApiError("UNAVAILABLE", "File uploads are unavailable.");
  }
  scannerConfig();
  return { token };
}
