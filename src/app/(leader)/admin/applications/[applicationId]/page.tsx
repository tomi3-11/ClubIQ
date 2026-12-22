import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { idParam, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ApiError } from "@/server/http/errors";
import { getApplication } from "@/server/modules/admissions/applications";
import { getMember } from "@/server/modules/members/service";
import { ConfirmMutation } from "../../actions";
import { cohortFor, requireLeaderPage, type AdminAccount } from "../../data";
import { AdminPage, panel, StateLabel } from "../../presentation";
import { DecisionForm } from "./decision-form";

export const metadata: Metadata = { title: "Review application" };

async function lookupMember(account: AdminAccount, userId: string) {
  try {
    return await getMember(account.db, account.access, userId);
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return undefined;
    throw error;
  }
}

export default async function ReviewApplication({ params }: PageProps<"/admin/applications/[applicationId]">) {
  const id = idParam((await params).applicationId);
  const account = await requireLeaderPage(`/admin/applications/${id}`);
  const application = await readResource(getApplication(account.db, account.access, id, true));
  if (!("userId" in application)) notFound();
  const [cohort, member, reviewer] = await Promise.all([
    cohortFor(account, application.cohort.id),
    lookupMember(account, application.userId),
    application.reviewedByUserId ? lookupMember(account, application.reviewedByUserId) : undefined,
  ]);
  const activeCohort = cohort.lifecycle === "UPCOMING" || cohort.lifecycle === "ACTIVE";
  const inactiveMember = member && "status" in member && member.status !== "ACTIVE";
  const pending = application.status === "PENDING";
  const canReopen = application.status === "REJECTED" || application.status === "WITHDRAWN";
  return (
    <AdminPage current="applications" cohortId={cohort.id} title={application.fullName}
      crumbs={[{ text: "Applications", href: `/admin/applications?cohort=${cohort.id}` }, { text: cohort.name, href: `/admin/cohorts/${cohort.id}` }]}>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <article className={panel}>
          <h2>Submitted application</h2>
          <StateLabel value={application.status} />
          <dl className="m-0 grid gap-4">
            <div><dt className="font-semibold">Verified email at submission</dt><dd>{application.email}</dd></div>
            <div><dt className="font-semibold">Submitted</dt><dd><WorkspaceTime value={application.submittedAt} /></dd></div>
            <div><dt className="font-semibold">Programme of study</dt><dd>{application.programmeOfStudy}</dd></div>
            {application.yearOfStudy !== null && <div><dt className="font-semibold">Year of study</dt><dd>{application.yearOfStudy}</dd></div>}
            <div><dt className="font-semibold">Motivation</dt><dd className="whitespace-pre-wrap break-words">{application.motivation}</dd></div>
            <div><dt className="font-semibold">Personal email confirmed</dt><dd>{application.personalEmailConfirmed ? "Yes" : "No"}</dd></div>
            <div><dt className="font-semibold">Privacy notice acknowledged</dt><dd>Version {application.privacyNoticeVersion} · <WorkspaceTime value={application.consentAt} /></dd></div>
          </dl>
        </article>
        <section className={panel}>
          <h2>{pending ? "Review decision" : "Recorded decision"}</h2>
          {pending && !activeCohort && <p className="text-muted">This cohort is closed to review decisions.</p>}
          {pending && activeCohort && (
            <>
              {inactiveMember && <p>Restore <Link href={`/admin/members/${application.userId}`}>this membership</Link> before approval.</p>}
              {application.reopenReason && <p className="whitespace-pre-wrap break-words">Reopened: {application.reopenReason}</p>}
              <DecisionForm id={id} version={application.version} canApprove={!inactiveMember} />
            </>
          )}
          {!pending && (
            <>
              <StateLabel value={application.status} />
              {application.reviewedAt && <p className="text-sm">Reviewed <WorkspaceTime value={application.reviewedAt} />
                {reviewer?.displayName && ` by ${reviewer.displayName}`}</p>}
              {application.reviewerNote && <div><h3>Internal reviewer note</h3><p className="whitespace-pre-wrap break-words">{application.reviewerNote}</p></div>}
              {application.publicDecisionMessage && <div><h3>Message to applicant</h3><p className="whitespace-pre-wrap break-words">{application.publicDecisionMessage}</p></div>}
              {application.status === "APPROVED" && <Link href={`/admin/cohorts/${cohort.id}/enrolments`} className="w-fit underline">Manage enrolments</Link>}
              {canReopen && activeCohort && <div><ConfirmMutation label="Reopen application"
                description="Return this application to the pending queue for a new review."
                path={`/admin/applications/${id}/reopen`} body={{ version: application.version }} reason /></div>}
            </>
          )}
        </section>
      </div>
    </AdminPage>
  );
}
