import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { optionalId, readPages, readResource, trackFilter, weekFilter } from "@/app/(member)/app/data";
import { SessionTime, WorkspaceTime } from "@/app/(member)/app/learning";
import { kindLabels } from "@/app/(member)/app/assignments/work-types";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { listAssignments } from "@/server/modules/assignments/service";
import { getSession, listPinned, listSessions } from "@/server/modules/curriculum/sessions";
import { CohortNav } from "../cohorts/cohort-nav";
import { choice, cohortsFor, requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Manage assignments" };
const path = "/admin/assignments";
const states = ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"] as const;

export default async function AssignmentsPage({ searchParams }: PageProps<"/admin/assignments">) {
  const search = await searchParams;
  const selected = optionalId(search.cohort);
  const account = await requireLeaderPage(selected ? `${path}?cohort=${selected}` : path);
  const cohorts = await cohortsFor(account);
  if (selected && !cohorts.some((item) => item.id === selected)) notFound();
  const cohort = cohorts.find((item) => item.id === selected) ?? cohorts.find((item) => item.lifecycle === "ACTIVE")
    ?? cohorts.find((item) => item.lifecycle === "UPCOMING") ?? cohorts[0];
  if (!cohort) return <AdminPage current="assignments" title="Assignments"><p>Create a cohort and schedule a session to start.</p></AdminPage>;

  const root = `${path}?cohort=${cohort.id}`;
  const requestedSession = optionalId(search.sessionId);
  const choosing = search.new === "1" && ["ACTIVE", "UPCOMING"].includes(cohort.lifecycle);
  const [pins, matchedSession] = await Promise.all([
    readPages((filter) => listPinned(account.db, account.access, cohort.id, filter, true)),
    requestedSession ? readResource(getSession(account.db, account.access, requestedSession)) : undefined,
  ]);
  const session = matchedSession?.cohortId === cohort.id ? matchedSession : undefined;
  const sessionId = session?.id;
  const tracks = pins.map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const week = weekFilter(search.week);
  const status = choice(search.status, states);
  const cursor = stringParam(search.cursor, 512);
  const common = { track, week, limit: 20, after: pageCursor(cursor) };
  const [assignments, schedule] = await Promise.all([
    choosing ? undefined : listAssignments(account.db, account.access, cohort.id, { ...common, status, sessionId }),
    choosing ? listSessions(account.db, account.access, cohort.id, common) :
      listSessions(account.db, account.access, cohort.id, { track, week, limit: 50 }),
  ]);
  const options = [...schedule.data];
  if (session && !options.some((item) => item.id === session.id)) options.push(session);
  return (
    <AdminPage current="assignments" cohortId={cohort.id} title={choosing ? "Choose an assignment session" : "Assignments"}
      crumbs={[{ href: `/admin/cohorts/${cohort.id}`, text: cohort.name }]}
      action={!choosing && ["ACTIVE", "UPCOMING"].includes(cohort.lifecycle) && <ButtonLink href={`${root}&new=1`}>New assignment</ButtonLink>}>
      <CohortNav id={cohort.id} current="Assignments" />
      <AdminFilters path={path} reset={choosing ? `${root}&new=1` : root}>
        {choosing && <input type="hidden" name="new" value="1" />}
        <FilterSelect name="cohort" label="Cohort" value={cohort.id} required all="Select a cohort"
          options={cohorts.map((item) => ({ value: item.id, label: item.name }))} />
        <FilterSelect name="track" label="Track" value={track} options={tracks.map((item) => ({ value: item.slug, label: item.name }))} />
        <label className="ui-field__label grid gap-1">Week<input name="week" type="number" min={1} max={40}
          defaultValue={week} className="ui-control w-24" /></label>
        {!choosing && <>
          <FilterSelect name="sessionId" label="Session" value={sessionId} options={options.map((item) => ({ value: item.id, label: item.title }))} />
          <FilterSelect name="status" label="Status" value={status} options={[...states]} />
        </>}
      </AdminFilters>
      {choosing ? <DataTable label="Sessions for a new assignment" rows={schedule.data} rowKey={(row) => row.id}
        empty="No sessions match these filters." columns={[
          { id: "title", label: "Session", rowHeader: true, cell: (row) => <Link href={`/admin/sessions/${row.id}`}>{row.title}</Link> },
          { id: "track", label: "Track and week", cell: (row) => `${row.track.name} · Week ${row.week}` },
          { id: "date", label: "Scheduled", cell: (row) => <SessionTime session={row} /> },
          { id: "action", label: "Assignment", cell: (row) => row.status === "CANCELLED" ? "Session cancelled" :
            <Link aria-label={`Create assignment for ${row.title}`} href={`/admin/sessions/${row.id}/assignments/new`}>Create assignment</Link> },
        ]} /> : assignments && <DataTable label="Cohort assignments" rows={assignments.data} rowKey={(row) => row.id}
        empty="No assignments match these filters." columns={[
          { id: "title", label: "Assignment", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.title}</Link> },
          { id: "track", label: "Track and week", cell: (row) => `${tracks.find((item) => item.slug === row.track)?.name ?? row.track} · Week ${row.week}` },
          { id: "session", label: "Session", cell: (row) => <Link href={`/admin/sessions/${row.sessionId}`}>{row.sessionTitle ?? "Open session"}</Link> },
          { id: "kind", label: "Kind", cell: (row) => row.kind ? kindLabels[row.kind] : "—" },
          { id: "due", label: "Due", cell: (row) => row.dueAt ? <WorkspaceTime value={row.dueAt} /> : "No deadline" },
          { id: "state", label: "Status", cell: (row) => <StateLabel value={row.lifecycle} /> },
        ]} />}
      <PageLinks path={path} nextCursor={choosing ? schedule.nextCursor : assignments?.nextCursor ?? null}
        search={{ cursor, cohort: cohort.id, track, week: week?.toString(), sessionId, status, new: choosing ? "1" : undefined }} />
    </AdminPage>
  );
}
