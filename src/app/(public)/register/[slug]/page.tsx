import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import { browseApplications } from "@/server/modules/admissions/applications";
import { ApplicationForm } from "../../account/application-form";
import { ApplicationStatus } from "../../account/application-status";
import { eligibleEnrolment, readAccount, signInHref } from "../../account/session";
import { SignOut } from "../../auth/sign-out";
import { Catalogue, CohortDates, cohortStatus } from "../../catalogue";
import { readCohort, readProgrammeRoadmaps, readSpringSchedule, type PublicCohort } from "../../data";
import { publishedNotice } from "../../privacy/notice";
import { ProgrammeTimetable, TrackSchedule } from "../../programme-details";

export async function generateMetadata({ params }: PageProps<"/register/[slug]">): Promise<Metadata> {
  const { data } = await readCohort((await params).slug);
  return { title: data?.name ?? "Cohort registration" };
}

async function Registration({ cohort, notice }: { cohort: PublicCohort; notice: ReturnType<typeof publishedNotice> }) {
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
        <ButtonLink href={`/app?cohort=${cohort.id}`}>Open cohort</ButtonLink>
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
        <p className="text-muted">{cohort.lifecycle === "UPCOMING" && !cohort.registrationOpensAt
          ? "Registration dates will be announced once confirmed."
          : "This cohort is currently closed to applications."}</p>
        <ButtonLink href={notice ? "/cohorts?registration=open" : "/cohorts"} variant="outline">
          {notice ? "Browse open cohorts" : "Browse cohorts"}
        </ButtonLink>
      </>
    );
  }
  if (!notice) {
    return (
      <>
        <p className="text-muted">Applications are paused while the privacy notice is unavailable.</p>
        <ButtonLink href="/cohorts" variant="outline">Browse cohorts</ButtonLink>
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
  return (
    <>
      <div className="grid gap-2 rounded-lg bg-sage p-4">
        <p className="break-words font-semibold">{account.me.user.email}</p>
        <p className="text-sm text-muted">Verified personal email</p>
        <SignOut label="Use a different account" returnTo={returnTo} />
      </div>
      <ApplicationForm target={{ cohortId: cohort.id }} noticeVersion={notice.version}
        initial={{ fullName: account.me.user.displayName ?? "", programmeOfStudy: "" }} />
    </>
  );
}

export default async function RegisterPage({ params }: PageProps<"/register/[slug]">) {
  const cohort = await readCohort((await params).slug);
  if (cohort.notFound) notFound();
  if (!cohort.data) {
    return <Catalogue title="Cohort unavailable" description="Try again in a moment."><Link href="/cohorts">All cohorts</Link></Catalogue>;
  }
  const notice = publishedNotice();
  const spring = cohort.data.slug === springIntake.slug;
  const [schedule, roadmaps] = spring ? await Promise.all([readSpringSchedule(), readProgrammeRoadmaps()]) : [];
  return (
    <div className="mx-auto grid max-w-public gap-8 px-page py-section md:grid-cols-[1fr_1.15fr] md:gap-x-12">
      <header className="grid content-start justify-items-start gap-3">
        <Link href="/cohorts" className="underline">All cohorts</Link>
        <p className="text-sm font-semibold text-primary">{cohortStatus(cohort.data, Boolean(notice))}</p>
        <h1 className="display-title break-words">{cohort.data.name}</h1>
        <p className="text-muted">{cohort.data.description}</p>
      </header>
      <section className="grid content-start gap-5 rounded-editorial-card border border-border bg-surface p-6 md:row-span-2"
        aria-labelledby="registration-title">
        <h2 id="registration-title">Registration</h2>
        <Registration cohort={cohort.data} notice={notice} />
      </section>
      <section className="grid content-start gap-3" aria-labelledby="cohort-dates">
        <h2 id="cohort-dates">Cohort dates</h2>
        <CohortDates cohort={cohort.data} />
      </section>
      {spring && <section className="grid gap-5 md:col-span-2" aria-labelledby="cohort-programme">
        <h2 id="cohort-programme" className="public-heading">Spring 2027 programme</h2>
        <div className="rounded-editorial-card bg-sage p-5 sm:p-6">
          <TrackSchedule schedule={schedule?.data ?? []} />
        </div>
        <p className="max-w-[67ch] text-muted">Bring weekly evidence of your work and make time to practise between sessions. Published dates and times are in East Africa Time and can change for university holidays.</p>
        {roadmaps?.data?.data.length ? <nav aria-label="Cohort roadmaps" className="ui-actions">
          {roadmaps.data.data.map((roadmap) => <ButtonLink key={roadmap.id} href={`/roadmaps/${roadmap.slug}`} variant="outline" pill>
            {roadmap.title}
          </ButtonLink>)}
        </nav> : null}
        {schedule?.data ? <ProgrammeTimetable schedule={schedule.data} /> :
          <p role="status" className="text-muted">The timetable is temporarily unavailable.</p>}
      </section>}
    </div>
  );
}
