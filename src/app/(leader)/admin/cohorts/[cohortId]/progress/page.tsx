import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readPages, trackFilter, weekFilter } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { cohortProgress } from "@/server/modules/assignments/progress";
import { listPinned } from "@/server/modules/curriculum/sessions";
import { cohortFor, requireLeaderPage, stringParam } from "../../../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../../../presentation";
import { CohortNav } from "../../cohort-nav";

export const metadata: Metadata = { title: "Cohort progress" };

export default async function CohortProgressPage({ params, searchParams }: PageProps<"/admin/cohorts/[cohortId]/progress">) {
  const id = idParam((await params).cohortId);
  const root = `/admin/cohorts/${id}`;
  const path = `${root}/progress`;
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const [cohort, pins] = await Promise.all([
    cohortFor(account, id), readPages((filter) => listPinned(account.db, account.access, id, filter, true)),
  ]);
  const tracks = pins.map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const week = weekFilter(search.week);
  const cursor = stringParam(search.cursor, 512);
  const { data, nextCursor } = await cohortProgress(account.db, account.access, id, { track, week, limit: 20, after: pageCursor(cursor) });
  return (
    <AdminPage current="cohorts" cohortId={id} title="Cohort progress" crumbs={[{ href: root, text: cohort.name }]}>
      <CohortNav id={id} current="Progress" />
      <AdminFilters path={path}>
        <FilterSelect name="track" label="Track" value={track} options={tracks.map((item) => ({ value: item.slug, label: item.name }))} />
        <label className="ui-field__label grid gap-1">Week
          <input name="week" type="number" min={1} max={40} defaultValue={week} className="ui-control w-24" />
        </label>
      </AdminFilters>
      <DataTable label="Student progress" rows={data} rowKey={(row) => row.userId} empty="No eligible enrolments on this page."
        columns={[
          { id: "student", label: "Member", rowHeader: true, cell: (row) => <Link href={`/admin/members/${row.userId}`}>{row.displayName ?? "Club member"}</Link> },
          { id: "status", label: "Enrolment", cell: (row) => <StateLabel value={row.enrolmentStatus} /> },
          { id: "submitted", label: "Submitted", numeric: true, cell: (row) => `${row.submitted} of ${row.applicable}` },
          { id: "graded", label: "Graded", numeric: true, cell: (row) => row.graded },
          { id: "drafted", label: "Drafts", numeric: true, cell: (row) => row.drafted },
        ]} />
      <PageLinks path={path} search={{ cursor, track, week: week?.toString() }} nextCursor={nextCursor} />
    </AdminPage>
  );
}
