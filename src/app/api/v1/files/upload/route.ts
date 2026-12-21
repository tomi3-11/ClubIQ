import { BlobError } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { z } from "zod";
import { requestAccess } from "@/server/auth/access";
import { runtimeConfig } from "@/server/config";
import { getDatabase } from "@/server/db";
import { ApiError } from "@/server/http/errors";
import { assertSameOrigin, readJson, validate } from "@/server/http/input";
import { apiRoute } from "@/server/http/route";
import { uploadConfiguration } from "@/server/integrations/storage/private-blob";
import { dispatchAfterResponse } from "@/server/jobs/immediate";
import { completeUpload, fileScanJob, issueUpload } from "@/server/modules/files/service";

const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("blob.generate-client-token"), payload: z.object({
    pathname: z.string().max(180), clientPayload: z.uuid(), multipart: z.literal(false),
  }) }),
  z.object({ type: z.literal("blob.upload-completed"), payload: z.object({
    blob: z.object({ pathname: z.string().max(180), contentType: z.string().max(80) }), tokenPayload: z.uuid(),
  }) }),
]);

export const maxDuration = 30;

export const POST = apiRoute(async (request, { requestId }) => {
  const config = runtimeConfig();
  const db = getDatabase(config.databaseUrl);
  const body = await readJson(request, z.unknown(), 8192);
  const event = validate(eventSchema, body);
  let token = process.env.BLOB_READ_WRITE_TOKEN;
  if (event.type === "blob.generate-client-token") {
    assertSameOrigin(request, config.appOrigin);
    await requestAccess(db, request, config.appOrigin).policy().requireMember();
    token = uploadConfiguration().token;
  }
  if (!token) throw new ApiError("UNAVAILABLE", "Private storage is unavailable.");
  try {
    const response = await handleUpload({
      token, request,
      // The SDK checks the signature against the original parsed body.
      body: body as HandleUploadBody,
      onBeforeGenerateToken: async (pathname, payload) => {
        const file = await issueUpload(db, requestAccess(db, request, config.appOrigin), validate(z.uuid(), payload), pathname);
        return {
          allowedContentTypes: [file.mimeType], maximumSizeInBytes: file.sizeBytes,
          validUntil: file.expiresAt!.getTime(), addRandomSuffix: false, allowOverwrite: false,
          callbackUrl: `${config.appOrigin}/api/v1/files/upload`, tokenPayload: file.id,
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const id = validate(z.uuid(), tokenPayload);
        await completeUpload(db, id, blob);
        dispatchAfterResponse(db, fileScanJob, `file-scan-${id}`, requestId);
      },
    });
    return Response.json(response);
  } catch (error) {
    if (error instanceof BlobError && /^(?:Vercel Blob: )?(?:Missing|Invalid) callback signature$/.test(error.message)) {
      throw new ApiError("FORBIDDEN", "The callback signature is invalid.");
    }
    throw error;
  }
});
