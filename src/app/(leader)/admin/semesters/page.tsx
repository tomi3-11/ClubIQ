import type { Metadata } from "next";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { listSemesters } from "@/server/modules/admissions/cohorts";
import { choice, requireLeaderPage, stringParam } from "../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";
import { SemesterEditor } from "./semester-form";

export const metadata: Metadata = { title: "Semesters" };
const statuses = ["PLANNED", "ACTIVE", "COMPLETED", "ARCHIVED"] as const;

export default async function SemestersPage({ searchParams }: PageProps<"/admin/semesters">) {
  const path = "/admin/semesters";
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const status = choice(search.status, statuses);
  const cursor = stringParam(search.cursor, 512);
  const { data, nextCursor } = await listSemesters(account.db, account.access, { status, after: pageCursor(cursor), limit: 20 });
  return (
    <AdminPage current="semesters" title="Semesters" action={<SemesterEditor />}>
      <AdminFilters path={path}><FilterSelect name="status" label="Status" value={status} options={[...statuses]} /></AdminFilters>
      <DataTable label="Semesters" rows={data} rowKey={(row) => row.id} empty="No semesters match this view."
        columns={[
          { id: "name", label: "Semester", rowHeader: true, cell: (row) => row.name },
          { id: "dates", label: "Dates", cell: (row) => <><AdminDate value={row.startDate} /> – <AdminDate value={row.endDate} /></> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          { id: "edit", label: "Action", cell: (row) => <SemesterEditor semester={row} /> },
        ]} />
      <PageLinks path={path} search={{ status, cursor }} nextCursor={nextCursor} />
    </AdminPage>
  );
}
