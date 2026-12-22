import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { encodeCursor } from "@/server/http/cursor";
import { listMembers } from "@/server/modules/members/service";
import { choice, memberCursor, requireLeaderPage, stringParam } from "../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";

export const metadata: Metadata = { title: "Manage members" };

export default async function AdminMembers({ searchParams }: PageProps<"/admin/members">) {
  const path = "/admin/members";
  const account = await requireLeaderPage(path);
  const params = await searchParams;
  const role = choice(params.role, ["LEADER", "MEMBER"] as const);
  const status = choice(params.status, ["ACTIVE", "SUSPENDED", "REMOVED"] as const);
  const search = stringParam(params.search);
  const cursor = stringParam(params.cursor, 512);
  const page = await listMembers(account.db, account.access, { role, status, search, after: memberCursor(cursor), limit: 20 });
  const members = page.data.flatMap((row) => "email" in row ? [row] : []);
  return (
    <AdminPage current="members" title="Members" action={<ButtonLink href="/admin/members/invites">Invite member</ButtonLink>}>
      <AdminFilters path={path}>
        <label className="ui-field__label grid gap-1">Name or email<input name="search" type="search" maxLength={120}
          className="ui-control" defaultValue={search ?? ""} /></label>
        <FilterSelect name="role" label="Role" value={role} options={["LEADER", "MEMBER"]} />
        <FilterSelect name="status" label="Status" value={status} options={["ACTIVE", "SUSPENDED", "REMOVED"]} />
      </AdminFilters>
      <DataTable label="Club members" rows={members} rowKey={(row) => row.userId} empty="No members match this view."
        columns={[
          { id: "name", label: "Member", rowHeader: true, cell: (row) =>
            <div className="grid gap-1"><Link href={`${path}/${row.userId}`}>{row.displayName ?? "Club member"}</Link>
              <span className="break-all text-sm text-muted">{row.email}</span></div> },
          { id: "role", label: "Role", cell: (row) => <StateLabel value={row.role} /> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          { id: "joined", label: "Joined", cell: (row) => <AdminDate value={row.joinedAt} /> },
          { id: "enrolments", label: "Enrolments", cell: (row) => row.enrolmentSummary &&
            `${row.enrolmentSummary.active} active · ${row.enrolmentSummary.completed} completed · ${row.enrolmentSummary.withdrawn} withdrawn` },
        ]} />
      <PageLinks path={path} search={{ role, status, search, cursor }} nextCursor={page.after ? encodeCursor(page.after) : null} />
    </AdminPage>
  );
}
