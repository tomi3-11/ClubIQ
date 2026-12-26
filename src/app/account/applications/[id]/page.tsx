import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { readCohort } from "@/app/(public)/data";
import { publishedNotice } from "@/app/(public)/privacy/notice";
import { ButtonLink } from "@/components/ui/button";
import { ApiError } from "@/server/http/errors";
import { getApplication } from "@/server/modules/admissions/applications";
import { AccountWorkspace, inMemberView } from "../../account-workspace";
import { ApplicationForm } from "../../application-form";
import { AccountDate, ApplicationStatus } from "../../application-status";
import { applicationsHref } from "../../links";
import { eligibleEnrolment, requireAccount } from "../../session";
import { WithdrawApplication } from "./withdraw";
import styles from "../../account.module.css";

export const metadata: Metadata = { title: "Application" };

export default async function ApplicationPage({ params, searchParams }: PageProps<"/account/applications/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { workspace } = await searchParams;
  const account = await requireAccount(applicationsHref({ id, asMember: workspace === "member" }));
  const asMember = inMemberView(account, workspace);
  const application = await getApplication(account.db, account.access, id, false).catch(error => {
    if (error instanceof ApiError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  const pending = application.status === "PENDING";
  const approved = application.status === "APPROVED";
  const notice = publishedNotice();
  const cohort = pending ? await readCohort(application.cohort.slug) : undefined;
  const enrolled = approved && await eligibleEnrolment(account, application.cohort.slug);
  const { fullName, programmeOfStudy, yearOfStudy, motivation } = application;

  return (
    <AccountWorkspace account={account} asMember={asMember} current="myApplications" title={application.cohort.name}
      crumbs={[{ href: applicationsHref({ asMember }), text: "My applications" }]}>
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="submitted-details">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="submitted-details">Submitted details</h2>
            <ApplicationStatus status={application.status} />
          </div>
          <dl className={styles.fields}>
            <div><dt>Full name</dt><dd>{fullName}</dd></div>
            <div><dt>Programme of study</dt><dd>{programmeOfStudy}</dd></div>
            {yearOfStudy !== null && <div><dt>Year of study</dt><dd>{yearOfStudy}</dd></div>}
            <div><dt>Motivation</dt><dd className="whitespace-pre-wrap">{motivation}</dd></div>
            <div><dt>Privacy notice acknowledged</dt>
              <dd>Version {application.privacyNoticeVersion} · <AccountDate value={application.consentAt} /></dd>
            </div>
          </dl>
        </section>
        <section className={styles.panel} aria-labelledby="application-status">
          <h2 id="application-status">{pending ? "Manage application" : "Application status"}</h2>
          <p className="text-sm text-muted">Submitted <AccountDate value={application.submittedAt} />
            {application.reviewedAt && <> · Reviewed <AccountDate value={application.reviewedAt} /></>}
          </p>
          {pending && <p>Application received. A leader will review it.</p>}
          {approved && !enrolled && <p>This approval has no active cohort access on your account.</p>}
          {application.publicDecisionMessage && <p className="whitespace-pre-wrap">{application.publicDecisionMessage}</p>}
          {enrolled && <ButtonLink className="w-fit" href={`/app?cohort=${application.cohort.id}`}>Open cohort</ButtonLink>}
          {pending && <>
            {cohort?.data?.registrationOpen && notice ? (
              <details className="min-w-0">
                <summary className="min-h-11 cursor-pointer font-semibold">Edit application</summary>
                <ApplicationForm key={application.version} initial={{ fullName, programmeOfStudy, yearOfStudy, motivation }}
                  noticeVersion={notice.version} target={{ applicationId: id, version: application.version, asMember }} />
              </details>
            ) : <p className="text-muted">Editing is unavailable. You can withdraw while the application is pending.</p>}
            <WithdrawApplication id={id} version={application.version} />
          </>}
        </section>
      </div>
    </AccountWorkspace>
  );
}
