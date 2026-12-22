import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { listAssignments } from "@/server/modules/assignments/service";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { idParam, pinnedRoadmaps, progressByAssignment, readPages, readResource, requireCohortPage, requireMemberPage, trackFilter } from "../../../data";
import { AssignmentList, SessionList } from "../../../learning";
import { panel, Workspace } from "../../../workspace";

export const metadata: Metadata = { title: "Learning roadmap" };

export default async function LearningRoadmap({ params, searchParams }: PageProps<"/app/cohorts/[cohortId]/roadmap">) {
  const id = idParam((await params).cohortId);
  const path = `/app/cohorts/${id}/roadmap`;
  const search = await searchParams;
  const account = await requireMemberPage(path, search);
  const cohort = await requireCohortPage(account, id);
  const roadmaps = await pinnedRoadmaps(account, id);
  const tracks = roadmaps.map(({ track }) => track);
  const track = trackFilter(search.track, tracks) ?? tracks[0]?.slug;
  const roadmap = roadmaps.find((item) => item.track.slug === track);
  if (!roadmap) {
    return <Workspace account={account} cohort={cohort} current="roadmap" title="Learning roadmap">
      <p className="text-muted">No roadmap revision has been assigned to this cohort.</p>
    </Workspace>;
  }
  const [sessions, assignments] = await readResource(Promise.all([
    readPages((filter) => listSessions(account.db, account.access, id, { ...filter, track, earliestFirst: true, publishedOnly: true })),
    readPages((filter) => listAssignments(account.db, account.access, id, { ...filter, track, publishedOnly: true })),
  ]));
  const statuses = await progressByAssignment(account, id, assignments.map((item) => item.id));
  const sessionsByWeek = Map.groupBy(sessions, (item) => item.weekId);
  const assignmentsByWeek = Map.groupBy(assignments, (item) => item.week);
  return (
    <Workspace account={account} cohort={cohort} current="roadmap" title={roadmap.revision.title}>
      {tracks.length > 1 && (
        <nav aria-label="Learning tracks" className="flex flex-wrap gap-3">
          {tracks.map((item) => (
            <Link key={item.slug} className={`ui-button ui-button--${item.slug === track ? "primary" : "outline"}`}
              href={`${path}?track=${item.slug}`} aria-current={item.slug === track ? "page" : undefined}>{item.name}</Link>
          ))}
        </nav>
      )}
      <section className={panel}>
        <p className="text-sm font-semibold text-primary">{roadmap.track.name} · Pinned revision {roadmap.revision.revisionNumber}</p>
        <p className="max-w-[68ch] text-muted">{roadmap.revision.summary}</p>
        {!!roadmap.revision.prerequisites.length && (
          <div><h2>Prerequisites</h2><ul className="list-disc pl-5">
            {roadmap.revision.prerequisites.map((item, index) => <li key={index}>{item}</li>)}
          </ul></div>
        )}
      </section>
      <section className="grid grid-cols-1 gap-3" aria-label="Weekly curriculum">
        {!roadmap.weeks.length && <p className="text-muted">No weeks are included in this revision.</p>}
        {roadmap.weeks.map((week, index) => {
          const schedule = sessionsByWeek.get(week.id) ?? [];
          const work = assignmentsByWeek.get(week.weekNumber) ?? [];
          const submitted = work.filter((item) => statuses.get(item.id)?.latestAttempt?.submittedAt).length;
          return (
            <details key={week.id} open={index === 0} className="group rounded-editorial-card border border-border bg-surface">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
                <span className="mono-label shrink-0 text-muted">W{String(week.weekNumber).padStart(2, "0")}</span>
                <span className="grid min-w-0 flex-1 gap-1 font-semibold">
                  <span>{week.title}</span>
                  {week.phase && <span className="text-xs font-normal text-muted">{week.phase}</span>}
                </span>
                {!!work.length && <span className="text-xs text-muted">{submitted} of {work.length} submitted</span>}
                <ChevronDown aria-hidden="true" size={18} className="shrink-0 group-open:rotate-180" />
              </summary>
              <div className="grid gap-5 rounded-b-editorial-card bg-sage p-5">
                {week.milestone && <p className="font-semibold">Milestone · {week.milestone}</p>}
                {!!week.objectives.length && (
                  <div><h3>Objectives</h3><ul className="list-disc pl-5">
                    {week.objectives.map((item, index) => <li key={index}>{item}</li>)}
                  </ul></div>
                )}
                {!!week.templates.length && (
                  <div className="grid gap-2"><h3>Session topics</h3><ul className="m-0 grid list-none gap-2 p-0">
                    {week.templates.map((item) => <li key={item.id}><p className="font-semibold">{item.title}</p>
                      <p className="whitespace-pre-wrap">{item.description}</p></li>)}
                  </ul></div>
                )}
                {!!week.resources.length && (
                  <div><h3>Resources</h3><ul className="list-disc pl-5">
                    {week.resources.map((item, index) => <li key={index}>
                      <a href={item.url} rel="external noreferrer" className="inline-flex min-h-11 items-center underline">{item.title}</a>
                    </li>)}
                  </ul></div>
                )}
                <div className="grid gap-2"><h3>Scheduled sessions</h3>
                  {schedule.length ? <SessionList sessions={schedule} /> : <p className="text-muted">No sessions scheduled for this week.</p>}
                </div>
                {!!work.length && <div className="grid gap-2"><h3>Assignments</h3>
                  <AssignmentList assignments={work} progress={statuses} tracks={tracks} />
                </div>}
              </div>
            </details>
          );
        })}
      </section>
    </Workspace>
  );
}
