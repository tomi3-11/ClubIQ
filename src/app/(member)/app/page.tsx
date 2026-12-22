import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { listAssignments } from "@/server/modules/assignments/service";
import { ownProgress } from "@/server/modules/assignments/progress";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { memberEnrolments, optionalId, pinnedRoadmaps, readPages, readResource, requireMemberPage } from "./data";
import { AssignmentList, ReportList, SessionLocation, SessionTime } from "./learning";
import { panel, Workspace } from "./workspace";

export const metadata: Metadata = { title: "Member overview" };

export default async function MemberOverview({ searchParams }: PageProps<"/app">) {
  const { cohort } = await searchParams;
  const account = await requireMemberPage("/app", { cohort });
  const enrolments = await memberEnrolments(account);
  const cohortId = optionalId(cohort);
  if (typeof cohort === "string" && !cohortId) {
    const legacy = enrolments.find((item) => item.cohort.slug === cohort);
    if (legacy) redirect(`/app?cohort=${legacy.cohort.id}`);
    notFound();
  }
  const selected = cohortId ? enrolments.find((item) => item.cohort.id === cohortId)
    : enrolments.find((item) => item.status === "ACTIVE") ?? enrolments[0];
  if (cohortId && !selected) notFound();
  if (!selected) {
    return (
      <Workspace account={account} current="overview" title="Overview">
        <section className={panel}>
          <h2>Your cohorts</h2>
          <p className="text-muted">You’re a club member but aren’t enrolled in a cohort.</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/cohorts?registration=open">Explore open cohorts</ButtonLink>
            <ButtonLink href="/app/reports" variant="outline">Browse reports</ButtonLink>
          </div>
        </section>
      </Workspace>
    );
  }
  const id = selected.cohort.id;
  const path = `/app/cohorts/${id}`;
  const now = new Date();
  const active = selected.status === "ACTIVE";
  const [sessions, work, tracks, progress, reports] = await readResource(Promise.all([
    active ? listSessions(account.db, account.access, id, { limit: 1, status: "PLANNED", from: now, earliestFirst: true, publishedOnly: true }) : null,
    listAssignments(account.db, account.access, id, {
      limit: 5, ...(active ? { status: "PUBLISHED" as const, dueFrom: now } : {}), publishedOnly: true,
    }),
    pinnedRoadmaps(account, id),
    readPages((filter) => ownProgress(account.db, account.access, id, filter)),
    listReports(account.db, account.access, { cohortId: id, limit: 3, publishedOnly: true }),
  ]));
  const next = sessions?.data[0];
  const statuses = new Map(progress.map((item) => [item.assignmentId, item]));
  const byTrack = Map.groupBy(progress, (item) => item.track);

  return (
    <Workspace account={account} cohort={selected} current="overview" title="Overview">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{active ? "Active enrolment" : "Read-only learning history"}</p>
        <ButtonLink href={`${path}/roadmap`} variant="outline">View roadmap</ButtonLink>
      </div>
      {active && (
        <section className="surface-inverse grid justify-items-start gap-3 rounded-editorial-card p-6" aria-labelledby="next-session">
          <h2 id="next-session">Next session</h2>
          {next ? (
            <>
              <p className="text-inverse-muted">{next.track.name} · Week {next.week}</p>
              <h3>{next.title}</h3>
              <p><SessionTime session={next} /></p>
              <SessionLocation location={next.location} />
              <ButtonLink href={`/app/sessions/${next.id}`} variant="accent">Session details</ButtonLink>
            </>
          ) : <p className="text-inverse-muted">No upcoming sessions are scheduled.</p>}
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={panel}>
          <h2>{active ? "Upcoming work" : "Assignment history"}</h2>
          {work.data.length ? <AssignmentList assignments={work.data} progress={statuses} tracks={tracks.map((row) => row.track)} />
            : <p className="text-muted">{active ? "No upcoming assignment deadlines." : "No published assignments."}</p>}
          <Link href={`${path}/assignments`} className="w-fit underline">All assignments</Link>
        </section>
        <section className={panel}>
          <h2>Track progress</h2>
          {tracks.length ? (
            <ul className="m-0 grid list-none gap-4 p-0">
              {tracks.map(({ track }) => {
                const rows = byTrack.get(track.slug) ?? [];
                const submitted = rows.filter(({ latestAttempt }) => latestAttempt?.submittedAt).length;
                return (
                  <li key={track.slug} className="grid gap-2">
                    <Link href={`${path}/progress?track=${track.slug}`} className="font-semibold underline">{track.name}</Link>
                    <p className="text-sm text-muted">{rows.length ? `${submitted} of ${rows.length} assignments submitted` : "No published assignments"}</p>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-muted">No tracks have been added to this cohort.</p>}
        </section>
      </div>
      {!!reports.data.length && <section className={panel}><h2>Recent reports</h2><ReportList reports={reports.data} /></section>}
    </Workspace>
  );
}
