import { apiRoute, ok } from "@/server/http/route";

export const runtime = "nodejs";

export const GET = apiRoute(() => ok({ status: "ok" }));
