import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listAssignments } from "@/server/modules/assignments/service";
import { getSession } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { idParam, pinnedRoadmaps, progressByAssignment, readPages, readResource, requireCohortPage, requireMemberPage } from "../../data";
import { AssignmentList, ReportList, SessionBadge, SessionLocation, SessionTime } from "../../learning";
import { panel, Workspace } from "../../workspace";

export const metadata: Metadata = { title: "Session details" };

export default async function SessionPage({ params }: PageProps<"/app/sessions/[sessionId]">) {
  const id = idParam((await params).sessionId);
  const account = await requireMemberPage(`/app/sessions/${id}`);
  const session = await readResource(getSession(account.db, account.access, id));
  if (session.visibility !== "PUBLISHED") notFound();
  const cohort = await requireCohortPage(account, session.cohortId);
  const path = `/app/cohorts/${session.cohortId}`;
  const [tracks, assignments, reports] = await readResource(Promise.all([
    pinnedRoadmaps(account, session.cohortId),
    readPages((filter) => listAssignments(account.db, account.access, session.cohortId, { ...filter, sessionId: id, publishedOnly: true })),
    listReports(account.db, account.access, { sessionId: id, limit: 10, publishedOnly: true }),
  ]));
  const week = tracks.find((item) => item.id === session.cohortRoadmapId)?.weeks.find((item) => item.id === session.weekId);
  const objectives = week?.templates.find((item) => item.id === session.templateId)?.objectives ?? [];
  const progress = await progressByAssignment(account, session.cohortId, assignments.map((item) => item.id));
  return (
    <Workspace account={account} cohort={cohort} current="sessions" title={session.title}>
      <section className={panel} aria-label="Session schedule">
        <SessionBadge status={session.status} />
        <p className="text-sm text-muted">{session.track.name} · Week {session.week}</p>
        <p><SessionTime session={session} /></p>
        {session.status !== "CANCELLED" && <SessionLocation location={session.location} />}
        {session.description && <p className="max-w-[68ch] whitespace-pre-line break-words">{session.description}</p>}
        {!!objectives.length && <div><h2>Objectives</h2><ul className="list-disc pl-5">
          {objectives.map((item, index) => <li key={index}>{item}</li>)}
        </ul></div>}
        <Link className="w-fit underline" href={`${path}/progress?view=attendance&track=${session.track.slug}`}>My attendance</Link>
      </section>
      <section className={panel}>
        <h2>Assignments</h2>
        {assignments.length ? <AssignmentList assignments={assignments} progress={progress} tracks={[session.track]} />
          : <p className="text-muted">No assignments have been released for this session.</p>}
      </section>
      <section className={panel}>
        <h2>Reports</h2>
        {reports.data.length ? <ReportList reports={reports.data} /> : <p className="text-muted">No published reports for this session.</p>}
        {reports.nextCursor && <Link href={`/app/reports?sessionId=${id}`} className="w-fit underline">All session reports</Link>}
      </section>
      {!!week?.resources.length && (
        <section className={panel}><h2>Week {session.week} resources</h2><ul className="m-0 list-disc pl-5">
          {week.resources.map((item, index) => <li key={index}>
            <a href={item.url} rel="external noreferrer" className="inline-flex min-h-11 items-center underline">{item.title}</a>
          </li>)}
        </ul></section>
      )}
      <Link href={`${path}/sessions`} className="w-fit underline">Back to sessions</Link>
    </Workspace>
  );
}
