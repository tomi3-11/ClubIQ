import type { Metadata } from "next";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { canonicalEmail } from "@/server/auth/email";
import { listInvites } from "@/server/modules/members/invites";
import { ConfirmMutation } from "../../actions";
import { choice, requireLeaderPage, stringParam } from "../../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../../presentation";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "Member invitations" };
const states = ["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"] as const;

export default async function InvitesPage({ searchParams }: PageProps<"/admin/members/invites">) {
  const path = "/admin/members/invites";
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const status = choice(search.status, states);
  const email = canonicalEmail(stringParam(search.email, 254)) ?? undefined;
  const cursor = stringParam(search.cursor, 512);
  const { data, nextCursor } = await listInvites(account.db, account.access, { status, email, after: pageCursor(cursor), limit: 20 });
  return (
    <AdminPage current="invites" title="Member invitations" action={<InviteForm />} crumbs={[{ href: "/admin/members", text: "Members" }]}>
      <AdminFilters path={path}>
        <label className="ui-field__label grid gap-1">Exact email<input name="email" type="email" maxLength={254}
          defaultValue={email ?? ""} className="ui-control" /></label>
        <FilterSelect name="status" label="Status" value={status} options={[...states]} />
      </AdminFilters>
      <DataTable label="Member invitations" rows={data} rowKey={(row) => row.id} empty="No invitations match this view."
        columns={[
          { id: "email", label: "Email", rowHeader: true, cell: (row) => <span className="break-all">{row.email}</span> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
          { id: "expiry", label: "Expires", cell: (row) => <WorkspaceTime value={row.expiresAt} /> },
          { id: "action", label: "Action", cell: (row) => row.status === "PENDING" && (
            <ConfirmMutation label="Revoke invitation" description="The recipient will no longer be able to accept this invitation."
              path={`/admin/member-invites/${row.id}/revoke`} body={{ version: row.version }} danger />
          ) },
        ]} />
      <PageLinks path={path} search={{ cursor, status, email }} nextCursor={nextCursor} />
    </AdminPage>
  );
}
