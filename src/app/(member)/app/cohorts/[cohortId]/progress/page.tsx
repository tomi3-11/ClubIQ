import type { Metadata } from "next";
import Link from "next/link";
import { pageCursor } from "@/app/(public)/data";
import { ownProgress } from "@/server/modules/assignments/progress";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { ownAttendance } from "@/server/modules/reports/attendance";
import { idParam, pageHref, pinnedRoadmaps, readPages, readResource, requireCohortPage, requireMemberPage, trackFilter } from "../../../data";
import { AttemptStatus, Filters, WorkspaceTime } from "../../../learning";
import { PageLinks, panel, Workspace } from "../../../workspace";

export const metadata: Metadata = { title: "My progress" };

const attendanceLabels = { PRESENT: "Present", ABSENT: "Absent", EXCUSED: "Excused", LATE: "Late" } as const;

export default async function ProgressPage({ params, searchParams }: PageProps<"/app/cohorts/[cohortId]/progress">) {
  const id = idParam((await params).cohortId);
  const path = `/app/cohorts/${id}/progress`;
  const search = await searchParams;
  const account = await requireMemberPage(path, search);
  const cohort = await requireCohortPage(account, id);
  const tracks = (await pinnedRoadmaps(account, id)).map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const cursor = typeof search.cursor === "string" ? search.cursor : undefined;
  const showAttendance = search.view === "attendance";
  const attendanceHref = pageHref(path, { view: "attendance", track });
  const summaryHref = pageHref(path, { track });

  return (
    <Workspace account={account} cohort={cohort} current="progress" title="My progress">
      <nav aria-label="Progress views" className="flex flex-wrap gap-3">
        <Link href={summaryHref} aria-current={!showAttendance ? "page" : undefined}
          className={`ui-button ui-button--${showAttendance ? "outline" : "primary"}`}>Assignments</Link>
        <Link href={attendanceHref} aria-current={showAttendance ? "page" : undefined}
          className={`ui-button ui-button--${showAttendance ? "primary" : "outline"}`}>Attendance</Link>
      </nav>
      {!!tracks.length && (
        <Filters path={path} track={track} tracks={tracks}>
          {showAttendance && <input type="hidden" name="view" value="attendance" />}
        </Filters>
      )}
      {showAttendance
        ? <Attendance account={account} id={id} path={path} track={track} cursor={cursor} />
        : <AssignmentProgress account={account} id={id} path={path} track={track} />}
    </Workspace>
  );
}

type ProgressProps = {
  account: Awaited<ReturnType<typeof requireMemberPage>>;
  id: string;
  path: string;
  track?: string;
};

async function AssignmentProgress({ account, id, track }: ProgressProps) {
  const entries = await readResource(readPages((filter) => ownProgress(account.db, account.access, id, { ...filter, track })));
  if (!entries.length) return <p className="text-muted">No published assignments yet.</p>;
  const submitted = entries.filter((entry) => entry.latestAttempt?.submittedAt).length;
  const weeks = Map.groupBy(entries, (entry) => entry.week);
  return (
    <>
      <section className={panel}>
        <h2>Assignment progress</h2>
        <p>{submitted} of {entries.length} assignments submitted</p>
        <progress value={submitted} max={entries.length} aria-label="Assignments submitted" className="h-3 w-full accent-primary" />
      </section>
      {[...weeks].sort(([a], [b]) => a - b).map(([week, rows]) => (
        <section className={panel} key={week}>
          <h2>Week {week}</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {rows.map((entry) => (
              <li key={entry.assignmentId} className="grid gap-1 border-t border-border pt-3">
                <h3>{entry.title}</h3>
                <p className="text-sm"><AttemptStatus progress={entry} /></p>
                {entry.latestAttempt && <p className="text-sm text-muted">Latest attempt {entry.latestAttempt.attemptNumber}
                  {entry.latestAttempt.submittedAt && <> · <WorkspaceTime value={entry.latestAttempt.submittedAt} /></>}</p>}
                {entry.bestScore !== null && <p className="text-sm">Best graded score {entry.bestScore} points</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

async function Attendance({ account, id, path, track, cursor }: ProgressProps & { cursor?: string }) {
  const [sessions, records] = await readResource(Promise.all([
    listSessions(account.db, account.access, id, {
      limit: 20, status: "COMPLETED", track, after: pageCursor(cursor), publishedOnly: true,
    }),
    readPages((filter) => ownAttendance(account.db, account.access, { ...filter, cohortId: id, track })),
  ]));
  const bySession = new Map(records.map((record) => [record.sessionId, record]));
  return (
    <>
      <section className={panel}>
        <h2>Attendance for completed sessions</h2>
        {sessions.data.length ? <ul className="m-0 grid list-none gap-3 p-0">
          {sessions.data.map((session) => {
            const record = bySession.get(session.id);
            return <li key={session.id} className="grid gap-1 border-t border-border pt-3">
              <h3><Link href={`/app/sessions/${session.id}`} className="underline">{session.title}</Link></h3>
              <p className="text-sm text-muted"><WorkspaceTime value={session.startsAt} /></p>
              <p>{record ? attendanceLabels[record.status] : "Unrecorded"}</p>
              {record?.note && <p className="break-words text-sm text-muted">{record.note}</p>}
            </li>;
          })}
        </ul> : <p className="text-muted">No completed sessions in this view.</p>}
      </section>
      <PageLinks path={path} nextCursor={sessions.nextCursor} search={{ cursor, track, view: "attendance" }} />
    </>
  );
}
