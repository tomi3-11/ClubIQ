import { readJson } from "@/server/http/input";
import { privateRequest } from "@/server/http/private-route";
import { apiRoute, ok } from "@/server/http/route";
import { uploadConfiguration } from "@/server/integrations/storage/private-blob";
import { allocateInput } from "@/server/modules/files/input";
import { allocateFile } from "@/server/modules/files/service";

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  await access.policy().requireLeader();
  uploadConfiguration();
  return ok(await allocateFile(db, access, await readJson(request, allocateInput, 4096), requestId), 201);
});
