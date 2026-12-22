import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dateFilter, optionalId, readPages, trackFilter, weekFilter } from "@/app/(member)/app/data";
import { SessionTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { listPinned, listSessions } from "@/server/modules/curriculum/sessions";
import { CohortNav } from "../cohorts/cohort-nav";
import { choice, cohortsFor, requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Manage sessions" };
const path = "/admin/sessions";
const states = ["PLANNED", "COMPLETED", "CANCELLED"] as const;
const visibilities = ["DRAFT", "PUBLISHED"] as const;

export default async function SessionListPage({ searchParams }: PageProps<"/admin/sessions">) {
  const search = await searchParams;
  const selected = optionalId(search.cohort);
  const account = await requireLeaderPage(selected ? `${path}?cohort=${selected}` : path);
  const cohorts = await cohortsFor(account);
  if (selected && !cohorts.some((item) => item.id === selected)) notFound();
  const cohort = cohorts.find((item) => item.id === selected) ?? cohorts.find((item) => item.lifecycle === "ACTIVE")
    ?? cohorts.find((item) => item.lifecycle === "UPCOMING") ?? cohorts[0];
  if (!cohort) return <AdminPage current="sessions" title="Sessions">
    <p className="text-muted">Create a cohort before scheduling sessions.</p><Link href="/admin/cohorts/new">Create cohort</Link>
  </AdminPage>;

  const root = `/admin/cohorts/${cohort.id}`;
  const pins = await readPages((filter) => listPinned(account.db, account.access, cohort.id, filter, true));
  const tracks = pins.map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const week = weekFilter(search.week);
  const status = choice(search.status, states);
  const visibility = choice(search.visibility, visibilities);
  const from = dateFilter(search.from);
  const to = dateFilter(search.to, true);
  const rangeError = !!(from && to && (from >= to || to.getTime() - from.getTime() > 366 * 86400_000));
  const cursor = stringParam(search.cursor, 512);
  const schedule = rangeError ? { data: [], nextCursor: null } : await listSessions(account.db, account.access, cohort.id, {
    track, week, status, visibility, from, to, limit: 20, after: pageCursor(cursor),
  });
  const open = cohort.lifecycle !== "COMPLETED" && cohort.lifecycle !== "ARCHIVED";
  return (
    <AdminPage current="sessions" cohortId={cohort.id} title="Sessions" crumbs={[{ href: root, text: cohort.name }]}
      action={open && <ButtonLink href={pins.length ? `${root}/sessions/new` : `${root}/roadmaps`}>
        {pins.length ? "New session" : "Pin a roadmap"}
      </ButtonLink>}>
      <CohortNav id={cohort.id} current="Sessions" />
      <AdminFilters path={path} reset={`${path}?cohort=${cohort.id}`}>
        <FilterSelect name="cohort" label="Cohort" value={cohort.id} required all="Select a cohort"
          options={cohorts.map((item) => ({ value: item.id, label: item.name }))} />
        <FilterSelect name="track" label="Track" value={track} options={tracks.map((item) => ({ value: item.slug, label: item.name }))} />
        <label className="ui-field__label grid gap-1">Week<input name="week" type="number" min={1} max={40}
          defaultValue={week} className="ui-control w-24" /></label>
        <FilterSelect name="status" label="Status" value={status} options={[...states]} />
        <FilterSelect name="visibility" label="Visibility" value={visibility} options={[...visibilities]} />
        <label className="ui-field__label grid gap-1">From (EAT)
          <input name="from" type="date" className="ui-control" defaultValue={from ? String(search.from) : ""} />
        </label>
        <label className="ui-field__label grid gap-1">Through (EAT)
          <input name="to" type="date" className="ui-control" defaultValue={to ? String(search.to) : ""} />
        </label>
      </AdminFilters>
      {rangeError ? <p role="alert">Choose an ordered date range of at most 366 days.</p> :
        <DataTable label="Cohort sessions" rows={schedule.data} rowKey={(row) => row.id} empty="No sessions match this view."
          columns={[
            { id: "title", label: "Session", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.title}</Link> },
            { id: "track", label: "Track and week", cell: (row) => `${row.track.name} · Week ${row.week}` },
            { id: "time", label: "Scheduled", cell: (row) => <SessionTime session={row} /> },
            { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
            { id: "visibility", label: "Visibility", cell: (row) => <StateLabel value={row.visibility} /> },
          ]} />}
      <PageLinks path={path} nextCursor={schedule.nextCursor} search={{ cursor, cohort: cohort.id, track, week: week?.toString(),
        status, visibility, from: from ? String(search.from) : undefined, to: to ? String(search.to) : undefined }} />
    </AdminPage>
  );
}
