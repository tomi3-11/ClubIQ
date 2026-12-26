import { CalendarDays, ChevronRight, Clock3, History, Map as MapIcon, MapPin, NotebookPen, PencilLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasActiveMembership, portalHome, requireAccount } from "@/app/account/session";
import { ButtonLink } from "@/components/ui/button";
import { listAssignments } from "@/server/modules/assignments/service";
import { ownProgress } from "@/server/modules/assignments/progress";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { memberEnrolments, optionalId, pageHref, pinnedRoadmaps, readPages, readResource } from "./data";
import { AssignmentList, AssignmentReleaseNote, ReportList, SessionLocation, SessionTime, submittedCount, WorkspaceTime } from "./learning";
import { OverviewLink, Spotlight } from "./overview";
import { RegistrationOverview } from "./registration-overview";
import styles from "./overview.module.css";
import { Workspace } from "./workspace";

export const metadata: Metadata = { title: "Member overview" };

export default async function MemberOverview({ searchParams }: PageProps<"/app">) {
  const { cohort } = await searchParams;
  const account = await requireAccount(pageHref("/app", { cohort }));
  // A verified account can see the welcome page. Only members may load learning data.
  if (!account.me.membership) return <RegistrationOverview account={account} />;
  if (!hasActiveMembership(account)) redirect(portalHome(account.me));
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
        <Spotlight label="Your cohorts" icon={MapIcon} title="Explore Friday Studio"
          href="/cohorts?registration=open" action="Explore open cohorts">
          <p>You’re a club member but aren’t enrolled in a cohort.</p>
        </Spotlight>
        <OverviewLink href="/app/reports">Browse reports</OverviewLink>
      </Workspace>
    );
  }
  const id = selected.cohort.id;
  const path = `/app/cohorts/${id}`;
  const asOf = new Date().toISOString();
  const active = selected.status === "ACTIVE";
  const [sessions, assignments, tracks, progress, reports] = await readResource(Promise.all([
    active ? readPages(filter => listSessions(account.db, account.access, id, {
      ...filter, earliestFirst: true, publishedOnly: true,
    })) : [],
    active ? readPages(filter => listAssignments(account.db, account.access, id, {
      ...filter, status: "PUBLISHED", publishedOnly: true,
    })) : listAssignments(account.db, account.access, id, { limit: 5, publishedOnly: true }).then(page => page.data),
    pinnedRoadmaps(account, id),
    readPages((filter) => ownProgress(account.db, account.access, id, filter)),
    listReports(account.db, account.access, { cohortId: id, limit: 3, publishedOnly: true }),
  ]));
  const next = sessions.find(session => session.status === "PLANNED" && session.startsAt >= asOf);
  const cancelled = new Set(sessions.filter(session => session.status === "CANCELLED").map(session => session.id));
  const statuses = new Map(progress.map((item) => [item.assignmentId, item]));
  const byTrack = Map.groupBy(progress, (item) => item.track);

  function workOrder(id: string) {
    const latest = statuses.get(id)?.latestAttempt;
    if (!latest) return 1;
    return latest.status === "DRAFT" ? 0 : 2;
  }

  // Break deadline ties with drafts and unstarted work. Open-ended work follows dated work.
  const work = active ? assignments.filter(item =>
    !cancelled.has(item.sessionId) && (!item.dueAt || item.dueAt >= asOf)
  ).sort((a, b) => {
    if (a.dueAt === b.dueAt) return workOrder(a.id) - workOrder(b.id);
    if (!a.dueAt) return 1;
    return b.dueAt ? a.dueAt.localeCompare(b.dueAt) : -1;
  }) : assignments;
  const priority = work.find(item => statuses.get(item.id)?.latestAttempt?.status === "DRAFT")
    ?? work.find(item => !statuses.get(item.id)?.latestAttempt);
  const attempt = priority && statuses.get(priority.id)?.latestAttempt;
  const draft = attempt?.status === "DRAFT" && priority?.currentRevisionId === attempt.revisionId ? attempt : undefined;
  const trackName = tracks.find(row => row.track.slug === priority?.track)?.track.name;

  return (
    <Workspace account={account} cohort={selected} current="overview" title="Overview"
      context={<p className={styles.enrolment} data-active={active}>
        {active ? "Active enrolment" : <><History size={15} aria-hidden="true" />Read-only learning history</>}
      </p>}
      action={<ButtonLink href={`${path}/roadmap`} variant="outline" className={styles.headerAction}>
        <MapIcon size={17} aria-hidden="true" />View roadmap
      </ButtonLink>}>
      {active && (next ? (
        <Spotlight label="Next session" icon={CalendarDays} title={next.title}
          href={`/app/sessions/${next.id}`} action="Session details">
          <p>{next.track.name} · Week {next.week}</p>
          <div><Clock3 size={16} aria-hidden="true" /><SessionTime session={next} /></div>
          {next.location && <div><MapPin size={16} aria-hidden="true" /><SessionLocation location={next.location} /></div>}
        </Spotlight>
      ) : priority ? (
        <Spotlight label={draft ? "In progress" : "Upcoming assignment"} icon={draft ? PencilLine : NotebookPen}
          title={priority.title} action={draft ? "Continue draft" : "View assignment"}
          href={`/app/assignments/${priority.id}${draft ? `/work/${draft.id}` : ""}`}>
          <p>{trackName ?? priority.track} · Week {priority.week}</p>
          <div><Clock3 size={16} aria-hidden="true" />
            <p>{priority.dueAt ? <>Due <WorkspaceTime value={priority.dueAt} /></> : "No deadline"}</p>
          </div>
        </Spotlight>
      ) : (
        <Spotlight label="Next session" icon={CalendarDays} title={selected.cohort.name}
          href={`${path}/sessions`} action="View sessions">
          <p>No upcoming sessions are scheduled.</p>
        </Spotlight>
      ))}
      <div className={styles.columns}>
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2>{active ? "Upcoming assignments" : "Assignment history"}</h2>
            <OverviewLink href={`${path}/assignments`} compact="All">All assignments</OverviewLink>
          </div>
          {work.length ? <AssignmentList overview assignments={work.slice(0, 5)} progress={statuses} tracks={tracks.map(row => row.track)} />
            : active && !progress.length ? <AssignmentReleaseNote enrolment={selected} next={next} />
            : <p className="text-muted">{active ? "No upcoming assignment deadlines." : "No released assignments."}</p>}
        </section>
        <div className={styles.stack}>
          <section className={styles.panel}>
            <h2>Track progress</h2>
            {tracks.length ? (
              <ul className={styles.tracks}>
                {tracks.map(({ track }) => {
                  const rows = byTrack.get(track.slug) ?? [];
                  const submitted = submittedCount(rows);
                  return (
                    <li key={track.slug} className="ui-progress">
                      <Link href={`${path}/progress?track=${track.slug}`}>
                        {track.name}<ChevronRight size={16} aria-hidden="true" />
                      </Link>
                      {rows.length > 0 && <progress value={submitted} max={rows.length} aria-label={`${track.name} assignments submitted`} />}
                      {rows.length
                        ? <p>Assignments submitted <span>{submitted} of {rows.length}</span></p>
                        : <p>No released assignments</p>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-muted">No tracks have been added to this cohort.</p>}
            <OverviewLink href={`${path}/progress`}>View progress</OverviewLink>
          </section>
          {active && !next && priority && <section className={styles.scheduleNote}>
            <CalendarDays size={20} aria-hidden="true" />
            <p>No upcoming sessions are scheduled.</p>
            <OverviewLink href={`${path}/sessions`}>View sessions</OverviewLink>
          </section>}
        </div>
      </div>
      {!!reports.data.length && <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <h2>Recent reports</h2>
          <OverviewLink href="/app/reports">All reports</OverviewLink>
        </div>
        <ReportList overview reports={reports.data} />
      </section>}
    </Workspace>
  );
}
