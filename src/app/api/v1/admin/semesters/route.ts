import { apiRoute, ok } from "@/server/http/route";
import { privateRequest } from "@/server/http/private-route";
import { readJson, readQuery } from "@/server/http/input";
import { parseTimePage } from "@/server/http/pagination";
import { semesterQuery, newSemester } from "@/server/modules/admissions/input";
import { listSemesters, createSemester } from "@/server/modules/admissions/cohorts";

export const GET = apiRoute(async (request) => {
  const { db, access } = privateRequest(request);
  const page = await listSemesters(db, access, parseTimePage(readQuery(request, semesterQuery)));
  return ok(page.data, 200, { nextCursor: page.nextCursor });
});

export const POST = apiRoute(async (request, { requestId }) => {
  const { db, access } = privateRequest(request);
  return ok(await createSemester(db, access, await readJson(request, newSemester), requestId), 201);
});
