import { z } from "zod";
import { ApiError } from "@/server/http/errors";
import { validate } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute } from "@/server/http/route";
import { privateStorage } from "@/server/integrations/storage/private-blob";
import { visibleFile } from "@/server/modules/files/service";

export const GET = apiRoute<RouteContext<"/api/v1/files/[id]/download">>(async (request, { requestId }, context) => {
  const { db, access } = privateRequest(request);
  const file = await visibleFile(db, access, validate(z.uuid(), (await context.params).id), requestId, true);
  if (file.state !== "READY") throw new ApiError("CONFLICT", "This file has not passed validation and scanning.");
  const blob = await privateStorage(process.env.BLOB_READ_WRITE_TOKEN).read(file.storageKey, request.signal);
  if (!blob || blob.size !== file.sizeBytes || blob.mimeType !== file.mimeType) {
    await blob?.stream.cancel();
    throw new ApiError("UNAVAILABLE", "The stored file is unavailable.");
  }
  return new Response(blob.stream, { headers: {
    "Content-Type": blob.mimeType,
    "Content-Length": String(blob.size),
    "Content-Disposition": `${blob.mimeType.startsWith("image/") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.safeOriginalName)}`,
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
    "Referrer-Policy": "no-referrer",
  } });
});
