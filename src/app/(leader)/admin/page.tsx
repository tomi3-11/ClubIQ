import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { optionalId } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ButtonLink } from "@/components/ui/button";
import { reviewApplications } from "@/server/modules/admissions/applications";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { cohortFor, cohortsFor, requireLeaderPage } from "./data";
import { AdminFilters, AdminPage, FilterSelect, panel, StateLabel } from "./presentation";

export const metadata: Metadata = { title: "Leadership overview" };

export default async function LeaderOverview({ searchParams }: PageProps<"/admin">) {
  const { cohort } = await searchParams;
  const account = await requireLeaderPage("/admin");
  const cohorts = await cohortsFor(account);
  const id = optionalId(cohort);
  if (id && !cohorts.some((item) => item.id === id)) notFound();
  const selected = cohorts.find((item) => item.id === id) ?? cohorts.find((item) => item.lifecycle === "ACTIVE")
    ?? cohorts.find((item) => item.lifecycle === "UPCOMING") ?? cohorts[0];
  if (!selected) {
    return (
      <AdminPage current="overview" title="Leadership overview">
        <section className={panel}>
          <h2>No cohorts yet</h2>
          <div className="flex flex-wrap gap-3"><ButtonLink href="/admin/semesters">Manage semesters</ButtonLink>
            <ButtonLink href="/admin/cohorts/new" variant="outline">Create cohort</ButtonLink></div>
        </section>
      </AdminPage>
    );
  }
  const [details, applications, sessions] = await Promise.all([
    cohortFor(account, selected.id),
    reviewApplications(account.db, account.access, selected.id, { limit: 5, status: "PENDING" }),
    listSessions(account.db, account.access, selected.id, {
      limit: 1, status: "PLANNED", from: new Date(), publishedOnly: true, earliestFirst: true,
    }),
  ]);
  const next = sessions.data[0];
  return (
    <AdminPage current="overview" cohortId={selected.id} title="Leadership overview">
      <AdminFilters path="/admin">
        <FilterSelect name="cohort" label="Cohort" value={selected.id} all="Default cohort"
          options={cohorts.map(({ id, name }) => ({ value: id, label: name }))} />
      </AdminFilters>
      <section className={`${panel} surface-inverse`}>
        <h2>{selected.name}</h2>
        <p>{selected.lifecycle.slice(0, 1)}{selected.lifecycle.slice(1).toLowerCase()} · {selected.registrationOpen ? "Registration open" : "Registration closed"}</p>
        <p className="text-inverse-muted">{details.counts.activeEnrolments}{details.capacity !== null && ` of ${details.capacity}`} active enrolments</p>
        <ButtonLink href={`/admin/cohorts/${selected.id}`} variant="accent" className="w-fit">Manage cohort</ButtonLink>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2>Pending applications</h2>
          {applications.data.length ? <ul className="m-0 grid list-none gap-3 p-0">
            {applications.data.map((application) => <li key={application.id} className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/admin/applications/${application.id}`}>{("fullName" in application && application.fullName) || "Review application"}</Link>
              <StateLabel value={application.status} />
            </li>)}
          </ul> : <p className="text-muted">No pending applications.</p>}
          <Link href={`/admin/applications?cohort=${selected.id}&status=PENDING`} className="w-fit underline">Open review queue</Link>
        </section>
        <section className={panel}>
          <h2>Next published session</h2>
          {next ? <><p className="font-semibold">{next.title}</p><p><WorkspaceTime value={next.startsAt} /></p></>
            : <p className="text-muted">No upcoming published sessions.</p>}
          <Link href={`/admin/cohorts/${selected.id}/progress`} className="w-fit underline">View cohort progress</Link>
        </section>
      </div>
      <section className={panel}>
        <h2>Review cohort work</h2>
        <nav aria-label="Cohort review tools" className="flex flex-wrap gap-3">
          <ButtonLink href={`/admin/assignments?cohort=${selected.id}`} variant="outline">Assignments and submissions</ButtonLink>
          <ButtonLink href={`/admin/reports?cohortId=${selected.id}`} variant="outline">Session reports</ButtonLink>
          <ButtonLink href={`/admin/attendance?cohort=${selected.id}`} variant="outline">Attendance</ButtonLink>
        </nav>
      </section>
    </AdminPage>
  );
}
