import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readResource } from "@/app/(member)/app/data";
import { SessionLocation, SessionTime } from "@/app/(member)/app/learning";
import { getSession } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { ConfirmMutation } from "../../actions";
import { cohortFor, requireLeaderPage } from "../../data";
import { AdminPage, panel, StateLabel } from "../../presentation";
import { SessionForm } from "../session-form";

export const metadata: Metadata = { title: "Manage session" };

export default async function SessionDetail({ params }: PageProps<"/admin/sessions/[sessionId]">) {
  const id = idParam((await params).sessionId);
  const path = `/admin/sessions/${id}`;
  const account = await requireLeaderPage(path);
  const session = await readResource(getSession(account.db, account.access, id));
  const [cohort, reports] = await Promise.all([
    cohortFor(account, session.cohortId), listReports(account.db, account.access, { sessionId: id, limit: 1 }),
  ]);
  const report = reports.data[0];
  const open = cohort.lifecycle !== "COMPLETED" && cohort.lifecycle !== "ARCHIVED";
  const editable = cohort.lifecycle !== "ARCHIVED";
  return (
    <AdminPage current="sessions" cohortId={cohort.id} title={session.title} crumbs={[
      { href: `/admin/cohorts/${cohort.id}`, text: cohort.name },
      { href: `/admin/sessions?cohort=${cohort.id}`, text: "Sessions" },
    ]}>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={panel}>
          <h2>{editable ? "Session settings" : "Archived session"}</h2>
          {editable ? <SessionForm cohortId={cohort.id} session={session} canReschedule={open} /> :
            <><p className="whitespace-pre-wrap">{session.description}</p><SessionLocation location={session.location} /></>}
        </section>
        <section className={panel}>
          <h2>Schedule and visibility</h2>
          <p>{session.track.name} · Week {session.week}{session.templateId ? "" : " · Extra session"}</p>
          <p><SessionTime session={session} /></p>
          <div className="flex flex-wrap gap-2"><StateLabel value={session.status} /><StateLabel value={session.visibility} /></div>
          {editable && (
            <div className="flex flex-wrap gap-2">
              {session.visibility === "DRAFT" && session.status !== "CANCELLED" && open && <ConfirmMutation
                label="Publish session" description="Make the schedule and location visible to eligible cohort members."
                path={path} method="PATCH" body={{ version: session.version, visibility: "PUBLISHED" }} />}
              {session.status === "PLANNED" && (
                <>
                  <ConfirmMutation label="Mark completed" description="Record the session as completed. Its dates can no longer be changed."
                    path={path} method="PATCH" body={{ version: session.version, status: "COMPLETED" }} />
                  <ConfirmMutation label="Cancel session" description="Cancel this session and close it to new assignment work. Submissions and attendance records are retained."
                    path={path} method="PATCH" body={{ version: session.version, status: "CANCELLED" }} danger />
                </>
              )}
            </div>
          )}
          <nav aria-label="Related session tools" className="grid justify-items-start gap-2">
            <Link href={`${path}/attendance`} className="underline">Attendance</Link>
            <Link href={`/admin/assignments?cohort=${cohort.id}&sessionId=${id}`} className="underline">Session assignments</Link>
            {open && session.status !== "CANCELLED" && <Link href={`${path}/assignments/new`} className="underline">Create assignment</Link>}
            {report ? <Link href={`/admin/reports/${report.id}`} className="underline">Open session report</Link>
              : session.status !== "CANCELLED" && <Link href={`/admin/reports/new?session=${id}`} className="underline">Create session report</Link>}
            <Link href={`/admin/cohorts/${cohort.id}/roadmaps`} className="underline">View cohort roadmaps</Link>
          </nav>
        </section>
      </div>
    </AdminPage>
  );
}
