import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { browseApplications } from "@/server/modules/admissions/applications";
import { ApplicationForm } from "../../account/application-form";
import { ApplicationStatus } from "../../account/application-status";
import { eligibleEnrolment, readAccount, signInHref } from "../../account/session";
import { SignOut } from "../../auth/sign-out";
import { Catalogue, CohortDates, cohortStatus } from "../../catalogue";
import { readCohort, type PublicCohort } from "../../data";
import { publishedNotice } from "../../privacy/notice";

export async function generateMetadata({ params }: PageProps<"/register/[slug]">): Promise<Metadata> {
  const { data } = await readCohort((await params).slug);
  return { title: data?.name ?? "Cohort registration" };
}

async function Registration({ cohort }: { cohort: PublicCohort }) {
  const account = await readAccount();
  const returnTo = `/register/${cohort.slug}`;
  const page = account.state === "verified"
    ? await browseApplications(account.db, { userId: account.me.user.id }, { limit: 1, cohortId: cohort.id })
    : undefined;
  const application = page?.data[0];

  if (account.state === "verified" && await eligibleEnrolment(account, cohort.slug)) {
    return (
      <>
        <p className="text-muted">You have access to this cohort through your ClubIQ membership.</p>
        <ButtonLink href={`/app?cohort=${cohort.slug}`}>Open cohort</ButtonLink>
        {application && <Link href={`/account/applications/${application.id}`} className="underline">View application</Link>}
      </>
    );
  }
  if (application) {
    return (
      <>
        <ApplicationStatus status={application.status} />
        <p className="text-muted">Your account already has an application for this cohort.</p>
        <ButtonLink href={`/account/applications/${application.id}`}>View application</ButtonLink>
      </>
    );
  }
  if (!cohort.registrationOpen) {
    return (
      <>
        <p className="text-muted">This cohort is currently closed to applications.</p>
        <ButtonLink href="/cohorts?registration=open" variant="outline">Browse open cohorts</ButtonLink>
      </>
    );
  }
  if (account.state !== "verified") {
    return (
      <>
        <p className="text-muted">Use a personal email address to apply. University email addresses are blocked.</p>
        <ButtonLink href={signInHref(returnTo)}>Sign in to apply</ButtonLink>
      </>
    );
  }
  const notice = publishedNotice();
  return (
    <>
      <div className="grid gap-2 rounded-lg bg-sage p-4">
        <p className="break-words font-semibold">{account.me.user.email}</p>
        <p className="text-sm text-muted">Verified personal email</p>
        <SignOut label="Use a different account" returnTo={returnTo} />
      </div>
      {notice ? (
        <ApplicationForm target={{ cohortId: cohort.id }} noticeVersion={notice.version}
          initial={{ fullName: account.me.user.displayName ?? "", programmeOfStudy: "" }} />
      ) : <p className="text-muted">Applications are paused while the privacy notice is unavailable.</p>}
    </>
  );
}

export default async function RegisterPage({ params }: PageProps<"/register/[slug]">) {
  const cohort = await readCohort((await params).slug);
  if (cohort.notFound) notFound();
  if (!cohort.data) {
    return <Catalogue title="Cohort unavailable" description="Try again in a moment."><Link href="/cohorts">All cohorts</Link></Catalogue>;
  }
  return (
    <div className="mx-auto grid max-w-public gap-8 px-page py-section md:grid-cols-[1fr_1.15fr] md:gap-x-12">
      <header className="grid content-start justify-items-start gap-3">
        <Link href="/cohorts" className="underline">All cohorts</Link>
        <p className="text-sm font-semibold text-primary">{cohortStatus(cohort.data)}</p>
        <h1 className="display-title break-words">{cohort.data.name}</h1>
        <p className="text-muted">{cohort.data.description}</p>
      </header>
      <section className="grid content-start gap-5 rounded-editorial-card border border-border bg-surface p-6 md:row-span-2"
        aria-labelledby="registration-title">
        <h2 id="registration-title">Registration</h2>
        <Registration cohort={cohort.data} />
      </section>
      <section className="grid content-start gap-3" aria-labelledby="cohort-dates">
        <h2 id="cohort-dates">Cohort dates</h2>
        <CohortDates cohort={cohort.data} />
      </section>
    </div>
  );
}
