import type { Metadata } from "next";
import Link from "next/link";
import { idParam } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { encodeCursor } from "@/server/http/cursor";
import { listEnrolments } from "@/server/modules/admissions/enrolments";
import { listMembers } from "@/server/modules/members/service";
import { ConfirmMutation } from "../../../actions";
import { choice, cohortFor, memberCursor, requireLeaderPage, stringParam } from "../../../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, panel, StateLabel } from "../../../presentation";
import { CohortNav } from "../../cohort-nav";
import { DirectEnrol } from "./direct-enrol";

export const metadata: Metadata = { title: "Cohort enrolments" };
const options = ["ACTIVE", "COMPLETED", "WITHDRAWN"] as const;

export default async function EnrolmentsPage({ params, searchParams }: PageProps<"/admin/cohorts/[cohortId]/enrolments">) {
  const id = idParam((await params).cohortId);
  const root = `/admin/cohorts/${id}`;
  const path = `${root}/enrolments`;
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const status = choice(search.status, options);
  const cursor = stringParam(search.cursor, 512);
  const candidate = stringParam(search.candidate);
  const candidateCursor = stringParam(search.candidateCursor, 512);
  const [cohort, enrolments] = await Promise.all([
    cohortFor(account, id), listEnrolments(account.db, account.access, id, { status, after: pageCursor(cursor), limit: 20 }),
  ]);
  const open = cohort.lifecycle === "UPCOMING" || cohort.lifecycle === "ACTIVE";
  const canManage = cohort.lifecycle !== "ARCHIVED";
  const members = open ? await listMembers(account.db, account.access, {
    status: "ACTIVE", search: candidate, eligibleOnly: true, after: memberCursor(candidateCursor), limit: 12,
  }) : undefined;
  const choices = members?.data.flatMap((member) => "email" in member ? [{
    id: member.userId, label: `${member.displayName ?? "Club member"} (${member.email})`,
  }] : []) ?? [];

  return (
    <AdminPage current="cohorts" cohortId={id} title="Enrolments" crumbs={[{ href: root, text: cohort.name }]}>
      <CohortNav id={id} current="Enrolments" />
      {open && members && (
        <section className={`${panel} max-w-2xl`}>
          <h2>Direct enrolment</h2>
          <p className="text-muted">Choose a verified active club member. Submitted applications are managed in the review queue.</p>
          <form method="get" action={path} aria-label="Find eligible members" className="flex flex-wrap items-end gap-3">
            {status && <input type="hidden" name="status" value={status} />}
            {cursor && <input type="hidden" name="cursor" value={cursor} />}
            <label className="ui-field__label grid gap-1">Name or email<input name="candidate" type="search" maxLength={120} className="ui-control" defaultValue={candidate ?? ""} /></label>
            <Button type="submit" variant="outline">Find members</Button>
          </form>
          {choices.length ? <DirectEnrol key={candidateCursor ?? candidate ?? "initial"} cohortId={id} members={choices} />
            : <p className="text-muted">No eligible members on this page.</p>}
          <PageLinks path={path} label="Eligible member pages" cursorParam="candidateCursor"
            search={{ cursor, candidateCursor, candidate, status }} nextCursor={members.after ? encodeCursor(members.after) : null} />
        </section>
      )}
      <AdminFilters path={path}>
        {candidate && <input type="hidden" name="candidate" value={candidate} />}
        {candidateCursor && <input type="hidden" name="candidateCursor" value={candidateCursor} />}
        <FilterSelect name="status" label="Enrolment status" value={status} options={[...options]} />
      </AdminFilters>
      <DataTable label="Cohort enrolments" rows={enrolments.data} rowKey={(row) => row.id} empty="No enrolments match this view."
        columns={[
          { id: "member", label: "Member", rowHeader: true, cell: (row) =>
            <div className="grid gap-1"><Link href={`/admin/members/${row.userId}`}>{row.displayName ?? "Club member"}</Link>
              <p className="break-all text-sm text-muted">{row.email}</p></div> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          { id: "enrolled", label: "Enrolled", cell: (row) => <AdminDate value={row.enrolledAt} /> },
          { id: "provenance", label: "Source", cell: (row) => row.approvedApplicationId
            ? <Link href={`/admin/applications/${row.approvedApplicationId}`}>Approved application</Link> : "Direct enrolment" },
          { id: "actions", label: "Actions", cell: (row) => {
            const target = `/admin/cohorts/${id}/enrolments/${row.userId}`;
            if (row.status === "WITHDRAWN" && open) return (
              <ConfirmMutation label="Restore enrolment" path={target} method="PATCH" reason
                description="Restore cohort access for this member if a place is available."
                body={{ version: row.version, status: "ACTIVE" }} />
            );
            if (row.status !== "ACTIVE" || !canManage) return null;
            return <div className="flex flex-wrap gap-2">
              <ConfirmMutation label="Complete enrolment" path={target} method="PATCH" reason
                description="Keep historical access and close this member’s enrolment to new work."
                body={{ version: row.version, status: "COMPLETED" }} />
              <ConfirmMutation label="Withdraw enrolment" path={target} method="PATCH" reason danger
                description="Remove access to this cohort and retain the enrolment record."
                body={{ version: row.version, status: "WITHDRAWN" }} />
            </div>;
          } },
        ]} />
      <PageLinks path={path} search={{ cursor, status, candidate, candidateCursor }} nextCursor={enrolments.nextCursor} />
    </AdminPage>
  );
}
