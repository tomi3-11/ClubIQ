import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { optionalId } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { reviewApplications } from "@/server/modules/admissions/applications";
import { choice, cohortsFor, requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Application review queue" };
const states = ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN"] as const;

export default async function ApplicationsQueue({ searchParams }: PageProps<"/admin/applications">) {
  const path = "/admin/applications";
  const query = await searchParams;
  const selected = optionalId(query.cohort);
  const account = await requireLeaderPage(selected ? `${path}?cohort=${selected}` : path);
  const cohorts = await cohortsFor(account);
  if (selected && !cohorts.some((item) => item.id === selected)) notFound();
  const cohort = cohorts.find((item) => item.id === selected) ?? cohorts.find((item) => item.lifecycle === "ACTIVE")
    ?? cohorts.find((item) => item.lifecycle === "UPCOMING") ?? cohorts[0];
  if (!cohort) return <AdminPage current="applications" title="Applications">
    <p className="text-muted">Create a cohort to start receiving applications.</p>
    <Link href="/admin/cohorts/new" className="w-fit underline">Create cohort</Link>
  </AdminPage>;

  const status = query.status === "ALL" ? undefined : choice(query.status, states) ?? "PENDING";
  const search = stringParam(query.search);
  const cursor = stringParam(query.cursor, 512);
  const { data, nextCursor } = await reviewApplications(account.db, account.access, cohort.id, {
    status, search, limit: 20, after: pageCursor(cursor),
  });
  const rows = data.flatMap((row) => "fullName" in row ? [row] : []);
  return (
    <AdminPage current="applications" cohortId={cohort.id} title="Applications" action={<Link href={`/admin/cohorts/${cohort.id}`}>Manage cohort</Link>}>
      <AdminFilters path={path} reset={`${path}?cohort=${cohort.id}`}>
        <FilterSelect name="cohort" label="Cohort" value={cohort.id} required all="Select a cohort"
          options={cohorts.map(({ id, name }) => ({ value: id, label: name }))} />
        <FilterSelect name="status" label="Application status" value={status ?? "ALL"} required all="Select a status"
          options={[...states, { value: "ALL", label: "All statuses" }]} />
        <label className="ui-field__label grid gap-1">Name, email, or programme
          <input name="search" type="search" className="ui-control" defaultValue={search ?? ""} maxLength={120} />
        </label>
      </AdminFilters>
      <DataTable label="Cohort applications" rows={rows} rowKey={(row) => row.id} empty="No applications match this queue."
        columns={[
          { id: "name", label: "Applicant", rowHeader: true, cell: (row) =>
            <div className="grid gap-1"><Link href={`${path}/${row.id}`}>{row.fullName}</Link>
              <p className="break-all text-sm text-muted">{row.email}</p></div> },
          { id: "programme", label: "Programme", cell: (row) => row.programmeOfStudy },
          { id: "submitted", label: "Submitted", cell: (row) => <WorkspaceTime value={row.submittedAt} /> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          { id: "review", label: "Review", cell: (row) => <Link href={`${path}/${row.id}`} aria-label={`Review ${row.fullName}`}>Open</Link> },
        ]} />
      <PageLinks path={path} search={{ cursor, cohort: cohort.id, status: status ?? "ALL", search }} nextCursor={nextCursor} />
    </AdminPage>
  );
}
