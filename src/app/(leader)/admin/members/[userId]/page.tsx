import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { idParam, readResource } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ownEnrolments } from "@/server/modules/admissions/enrolments";
import { getMember } from "@/server/modules/members/service";
import { ConfirmMutation } from "../../actions";
import { requireLeaderPage, stringParam } from "../../data";
import { AdminDate, AdminPage, PageLinks, panel, StateLabel } from "../../presentation";

export const metadata: Metadata = { title: "Member administration" };

export default async function AdminMember({ params, searchParams }: PageProps<"/admin/members/[userId]">) {
  const id = idParam((await params).userId);
  const path = `/admin/members/${id}`;
  const account = await requireLeaderPage(path);
  const { cursor: rawCursor } = await searchParams;
  const cursor = stringParam(rawCursor, 512);
  const [member, recent, enrolments] = await Promise.all([
    readResource(getMember(account.db, account.access, id)),
    account.access.hasRecentVerification(),
    ownEnrolments(account.db, id, { limit: 12, after: pageCursor(cursor) }),
  ]);
  if (!("status" in member)) notFound();
  const self = account.me.user.id === id;
  const verifyHref = `/sign-in?${new URLSearchParams({ verify: "email", returnTo: path })}`;
  const statusPath = `/admin/members/${id}/status`;
  const restoreNeedsEmail = member.role === "LEADER";
  return (
    <AdminPage current="members" title={member.displayName ?? "Club member"} crumbs={[{ href: "/admin/members", text: "Members" }]}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2>Identity and membership</h2>
          <dl className="m-0 grid gap-3">
            <div><dt className="font-semibold">Email</dt><dd>{member.email}</dd></div>
            <div><dt className="font-semibold">Role</dt><dd><StateLabel value={member.role} /></dd></div>
            <div><dt className="font-semibold">Status</dt><dd><StateLabel value={member.status} /></dd></div>
            <div><dt className="font-semibold">Joined</dt><dd><AdminDate value={member.joinedAt} /></dd></div>
            {member.removedAt && <div><dt className="font-semibold">Removed</dt><dd><AdminDate value={member.removedAt} /></dd></div>}
          </dl>
        </section>
        <section className={panel}>
          <h2>Membership actions</h2>
          {!recent && (member.status !== "REMOVED" || restoreNeedsEmail) && (
            <>
              <p className="text-muted">Confirm your email before changing roles or suspending or removing a member.</p>
              <ButtonLink href={verifyHref} variant="outline" className="w-fit">Verify your email</ButtonLink>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {recent && member.status === "ACTIVE" && (
              <>
                <ConfirmMutation label={member.role === "LEADER" ? "Change to member" : "Promote to leader"}
                  description={member.role === "LEADER" ? "Remove leadership permissions and keep club membership." : "Grant access to leadership tools and private administration records."}
                  method="PATCH" path={`/admin/members/${id}/role`} body={{ role: member.role === "LEADER" ? "MEMBER" : "LEADER", version: member.version }}
                  verifyHref={verifyHref} nextLocation={self ? "/app" : undefined} />
                <ConfirmMutation label="Suspend member" description="Revoke current sessions and block member access. Existing enrolments are retained."
                  method="PATCH" path={statusPath} body={{ status: "SUSPENDED", version: member.version }}
                  danger verifyHref={verifyHref} nextLocation={self ? "/account" : undefined} />
              </>
            )}
            {recent && member.status !== "REMOVED" && (
              <ConfirmMutation label="Remove member" description="Revoke current sessions and withdraw active cohort enrolments. Historical records are retained."
                method="PATCH" path={statusPath} body={{ status: "REMOVED", version: member.version }}
                danger verifyHref={verifyHref} nextLocation={self ? "/account" : undefined} />
            )}
            {member.status !== "ACTIVE" && (recent || !restoreNeedsEmail) && (
              <ConfirmMutation label="Restore membership" description="Restore club access. Previously withdrawn enrolments must be restored separately."
                method="PATCH" path={statusPath} body={{ status: "ACTIVE", version: member.version }} verifyHref={verifyHref} />
            )}
          </div>
        </section>
      </div>
      <section className={panel}>
        <h2>Cohort history</h2>
        <DataTable label="Member cohort history" rows={enrolments.data} rowKey={(row) => row.id} empty="No cohort enrolments."
          columns={[
            { id: "cohort", label: "Cohort", rowHeader: true, cell: (row) =>
              <Link href={`/admin/cohorts/${row.cohort.id}/enrolments`}>{row.cohort.name}</Link> },
            { id: "status", label: "Status", cell: (row) => <StateLabel value={row.status} /> },
            { id: "enrolled", label: "Enrolled", cell: (row) => <AdminDate value={row.enrolledAt} /> },
          ]} />
        <PageLinks path={path} search={{ cursor }} nextCursor={enrolments.nextCursor} />
      </section>
    </AdminPage>
  );
}
