import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dateFilter, optionalId, readPages, trackFilter } from "@/app/(member)/app/data";
import { SessionTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { listPinned, listSessions } from "@/server/modules/curriculum/sessions";
import { cohortsFor, requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Attendance" };
const path = "/admin/attendance";

export default async function AttendanceIndex({ searchParams }: PageProps<"/admin/attendance">) {
  const search = await searchParams;
  const selected = optionalId(search.cohort);
  const account = await requireLeaderPage(selected ? `${path}?cohort=${selected}` : path);
  const cohorts = await cohortsFor(account);
  if (selected && !cohorts.some((item) => item.id === selected)) notFound();
  const cohort = cohorts.find((item) => item.id === selected) ?? cohorts.find((item) => item.lifecycle === "ACTIVE") ?? cohorts[0];
  if (!cohort) return <AdminPage current="attendance" title="Attendance"><p className="text-muted">No cohorts have been created yet.</p></AdminPage>;
  const pins = await readPages((filter) => listPinned(account.db, account.access, cohort.id, filter, true));
  const tracks = pins.map((item) => item.track);
  const track = trackFilter(search.track, tracks);
  const from = dateFilter(search.from);
  const to = dateFilter(search.to, true);
  const rangeError = !!(from && to && (from >= to || to.getTime() - from.getTime() > 366 * 86400_000));
  const cursor = stringParam(search.cursor, 512);
  const sessions = rangeError ? { data: [], nextCursor: null } : await listSessions(account.db, account.access, cohort.id, {
    track, from, to, after: pageCursor(cursor), limit: 20,
  });
  return (
    <AdminPage current="attendance" cohortId={cohort.id} title="Attendance" crumbs={[{ href: `/admin/cohorts/${cohort.id}`, text: cohort.name }]}>
      <AdminFilters path={path} reset={`${path}?cohort=${cohort.id}`}>
        <FilterSelect name="cohort" label="Cohort" value={cohort.id} required all="Select a cohort"
          options={cohorts.map((item) => ({ value: item.id, label: item.name }))} />
        <FilterSelect name="track" label="Track" value={track} options={tracks.map((item) => ({ value: item.slug, label: item.name }))} />
        <label className="ui-field__label grid gap-1">From (EAT)
          <input name="from" type="date" className="ui-control" defaultValue={from ? String(search.from) : ""} />
        </label>
        <label className="ui-field__label grid gap-1">Through (EAT)
          <input name="to" type="date" className="ui-control" defaultValue={to ? String(search.to) : ""} />
        </label>
      </AdminFilters>
      {rangeError ? <p role="alert">Choose an ordered date range of at most 366 days.</p> :
        <DataTable label="Sessions for attendance" rows={sessions.data} rowKey={(row) => row.id} empty="No sessions match this view."
          columns={[
            { id: "session", label: "Session", rowHeader: true, cell: (row) =>
              <Link href={`/admin/sessions/${row.id}/attendance`}>{row.title}</Link> },
            { id: "track", label: "Track and week", cell: (row) => `${row.track.name} · Week ${row.week}` },
            { id: "schedule", label: "Scheduled", cell: (row) => <SessionTime session={row} /> },
            { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          ]} />}
      <PageLinks path={path} nextCursor={sessions.nextCursor} search={{ cursor, cohort: cohort.id, track,
        from: from ? String(search.from) : undefined, to: to ? String(search.to) : undefined }} />
    </AdminPage>
  );
}
