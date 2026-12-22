import type { Metadata } from "next";
import Link from "next/link";
import { optionalId } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { listCohorts } from "@/server/modules/admissions/cohorts";
import { choice, requireLeaderPage, semestersFor, stringParam } from "../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Cohorts" };
const states = ["DRAFT", "UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"] as const;

export default async function CohortsPage({ searchParams }: PageProps<"/admin/cohorts">) {
  const path = "/admin/cohorts";
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const lifecycle = choice(search.lifecycle, states);
  const semesterId = optionalId(search.semester);
  const cursor = stringParam(search.cursor, 512);
  const [semesters, { data, nextCursor }] = await Promise.all([
    semestersFor(account),
    listCohorts(account.db, account.access, { lifecycle, semesterId, after: pageCursor(cursor), limit: 20 }),
  ]);
  const names = new Map(semesters.map(({ id, name }) => [id, name]));
  return (
    <AdminPage current="cohorts" title="Cohorts" action={<ButtonLink href="/admin/cohorts/new">Create cohort</ButtonLink>}>
      <AdminFilters path={path}>
        <FilterSelect name="semester" label="Semester" value={semesterId} options={semesters.map(({ id, name }) => ({ value: id, label: name }))} />
        <FilterSelect name="lifecycle" label="Lifecycle" value={lifecycle} options={[...states]} />
      </AdminFilters>
      <DataTable label="Cohorts" rows={data} rowKey={(row) => row.id} empty="No cohorts match this view."
        columns={[
          { id: "name", label: "Cohort", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.name}</Link> },
          { id: "semester", label: "Semester", cell: (row) => names.get(row.semesterId) },
          { id: "dates", label: "Dates", cell: (row) => <><AdminDate value={row.startsAt} /> – <AdminDate value={row.endsAt} /></> },
          { id: "lifecycle", label: "Lifecycle", cell: (row) => <StateLabel value={row.lifecycle} /> },
          { id: "registration", label: "Registration", cell: (row) => row.registrationOpen ? "Open" : "Closed" },
          { id: "capacity", label: "Capacity", numeric: true, cell: (row) => row.capacity ?? "Unlimited" },
        ]} />
      <PageLinks path={path} search={{ cursor, lifecycle, semester: semesterId }} nextCursor={nextCursor} />
    </AdminPage>
  );
}
