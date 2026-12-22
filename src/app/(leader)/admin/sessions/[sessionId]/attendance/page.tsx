import type { Metadata } from "next";
import { idParam, readResource } from "@/app/(member)/app/data";
import { SessionTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { getSession } from "@/server/modules/curriculum/sessions";
import { roster } from "@/server/modules/reports/attendance";
import { requireLeaderPage, stringParam } from "../../../data";
import { AdminPage, PageLinks, StateLabel } from "../../../presentation";
import { AttendanceRoster } from "./roster-form";

export const metadata: Metadata = { title: "Session attendance" };

export default async function SessionAttendance({ params, searchParams }: PageProps<"/admin/sessions/[sessionId]/attendance">) {
  const id = idParam((await params).sessionId);
  const path = `/admin/sessions/${id}/attendance`;
  const account = await requireLeaderPage(path);
  const cursor = stringParam((await searchParams).cursor, 512);
  const [session, page] = await Promise.all([
    readResource(getSession(account.db, account.access, id)),
    readResource(roster(account.db, account.access, id, { limit: 40, after: pageCursor(cursor) })),
  ]);
  return (
    <AdminPage current="attendance" cohortId={session.cohortId} title={`Attendance · ${session.title}`} crumbs={[
      { text: "Attendance", href: `/admin/attendance?cohort=${session.cohortId}` },
      { text: "Session", href: `/admin/sessions/${id}` },
    ]}>
      <div className="flex flex-wrap items-center gap-3"><StateLabel value={session.status} /><p><SessionTime session={session} /></p></div>
      <AttendanceRoster key={cursor ?? "initial"} sessionId={id} initial={page.data} />
      <PageLinks path={path} search={{ cursor }} nextCursor={page.nextCursor} />
    </AdminPage>
  );
}
