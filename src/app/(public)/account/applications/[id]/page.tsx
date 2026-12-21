import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ButtonLink } from "@/components/ui/button";
import { ApiError } from "@/server/http/errors";
import { getApplication } from "@/server/modules/admissions/applications";
import { readCohort } from "../../../data";
import { publishedNotice } from "../../../privacy/notice";
import { ApplicationForm } from "../../application-form";
import { AccountDate, ApplicationStatus } from "../../application-status";
import { eligibleEnrolment, requireAccount } from "../../session";
import { WithdrawApplication } from "./withdraw";

export const metadata: Metadata = { title: "Application" };

export default async function ApplicationPage({ params }: PageProps<"/account/applications/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const account = await requireAccount(`/account/applications/${id}`);
  const application = await getApplication(account.db, account.access, id, false).catch((error) => {
    if (error instanceof ApiError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  const pending = application.status === "PENDING";
  const approved = application.status === "APPROVED";
  const notice = publishedNotice();
  const cohort = pending ? await readCohort(application.cohort.slug) : undefined;
  const enrolled = approved && await eligibleEnrolment(account, application.cohort.slug);

  return (
    <article className="grid gap-6">
      <header className="grid justify-items-start gap-3">
        <h1 className="display-title">{application.cohort.name}</h1>
        <ApplicationStatus status={application.status} />
        {pending && <p className="text-muted">Application received. A leader will review it.</p>}
        {approved && !enrolled && <p className="text-muted">This approval has no active cohort access on your account.</p>}
        {enrolled && <ButtonLink href={`/app?cohort=${application.cohort.slug}`}>Open cohort</ButtonLink>}
        <p className="text-sm text-muted">Submitted <AccountDate value={application.submittedAt} />
          {application.reviewedAt && <> · Reviewed <AccountDate value={application.reviewedAt} /></>}
        </p>
        {application.publicDecisionMessage && <p className="whitespace-pre-wrap break-words">{application.publicDecisionMessage}</p>}
      </header>
      <section className="grid gap-4 rounded-editorial-card border border-border bg-surface p-6" aria-labelledby="submitted-details">
        <h2 id="submitted-details">Submitted details</h2>
        <dl className="m-0 grid gap-4">
          <div><dt className="font-semibold">Full name</dt><dd className="break-words">{application.fullName}</dd></div>
          <div><dt className="font-semibold">Programme of study</dt><dd className="break-words">{application.programmeOfStudy}</dd></div>
          {application.yearOfStudy !== null && <div><dt className="font-semibold">Year of study</dt><dd>{application.yearOfStudy}</dd></div>}
          <div><dt className="font-semibold">Motivation</dt><dd className="whitespace-pre-wrap break-words">{application.motivation}</dd></div>
          <div><dt className="font-semibold">Privacy notice acknowledged</dt>
            <dd>Version {application.privacyNoticeVersion} · <AccountDate value={application.consentAt} /></dd>
          </div>
        </dl>
      </section>
      {pending && (
        <section className="grid justify-items-start gap-4 rounded-editorial-card border border-border bg-surface p-6"
          aria-labelledby="manage-application">
          <h2 id="manage-application">Manage application</h2>
          {cohort?.data?.registrationOpen && notice ? (
            <details className="w-full">
              <summary className="min-h-11 cursor-pointer font-semibold">Edit application</summary>
              <ApplicationForm key={application.version} initial={application} noticeVersion={notice.version}
                target={{ applicationId: id, version: application.version }} />
            </details>
          ) : <p className="text-muted">Editing is unavailable. You can withdraw while the application is pending.</p>}
          <WithdrawApplication id={id} version={application.version} />
        </section>
      )}
      <Link href="/account/applications" className="w-fit underline">Back to my applications</Link>
    </article>
  );
}
