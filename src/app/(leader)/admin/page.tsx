import {
  BookOpenText, CalendarDays, ChartNoAxesColumn, ChevronRight, ClipboardCheck, Inbox, LockKeyhole, LockKeyholeOpen,
  GraduationCap, ListChecks, UserRound, Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { optionalId } from "@/app/(member)/app/data";
import { SessionTime } from "@/app/(member)/app/learning";
import { OverviewLink, Spotlight } from "@/app/(member)/app/overview";
import styles from "@/app/(member)/app/overview.module.css";
import { ButtonLink } from "@/components/ui/button";
import { reviewApplications } from "@/server/modules/admissions/applications";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { cohortFor, cohortsFor, requireLeaderPage } from "./data";
import { AdminDate, AdminPage } from "./presentation";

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
        <Spotlight leader label="Cohorts" icon={GraduationCap} title="No cohorts yet" href="/admin/cohorts/new" action="Create cohort">
          <p>Choose a semester for your first cohort.</p>
        </Spotlight>
        <OverviewLink href="/admin/semesters">Manage semesters</OverviewLink>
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
  const root = `/admin/cohorts/${selected.id}`;
  const lifecycle = selected.lifecycle.slice(0, 1) + selected.lifecycle.slice(1).toLowerCase();
  const Registration = selected.registrationOpen ? LockKeyholeOpen : LockKeyhole;
  const enrolled = details.counts.activeEnrolments;
  const tools = [
    { label: "Assignments and submissions", href: `/admin/assignments?cohort=${selected.id}`, icon: ListChecks },
    { label: "Session reports", href: `/admin/reports?cohortId=${selected.id}`, icon: BookOpenText },
    { label: "Attendance", href: `/admin/attendance?cohort=${selected.id}`, icon: ClipboardCheck },
  ];
  return (
    <AdminPage current="overview" cohortId={selected.id} title="Leadership overview"
      action={<ButtonLink href={`${root}/progress`} variant="outline" className={styles.headerAction}>
        <ChartNoAxesColumn size={17} aria-hidden="true" />View cohort progress
      </ButtonLink>}>
      <Spotlight leader label={`${lifecycle} cohort`} icon={GraduationCap} title={selected.name}
        href={root} action="Manage cohort">
        <div><Users size={16} aria-hidden="true" />
          <p>{enrolled}{details.capacity !== null && ` of ${details.capacity}`} active {enrolled === 1 && details.capacity === null ? "enrolment" : "enrolments"}</p>
        </div>
        <div><Registration size={16} aria-hidden="true" />{selected.registrationOpen ? "Registration open" : "Registration closed"}</div>
      </Spotlight>
      <div className={styles.columns} data-queue={applications.data.length < 4 ? "short" : "full"}>
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2>Pending applications</h2>
            <OverviewLink href={`/admin/applications?cohort=${selected.id}&status=PENDING`} compact="Review">Open review queue</OverviewLink>
          </div>
          {applications.data.length ? <ul className={styles.applications}>
            {applications.data.map(application => <li key={application.id}>
              <Link href={`/admin/applications/${application.id}`}>
                <span className={styles.tile}><UserRound size={17} aria-hidden="true" /></span>
                <span>{("fullName" in application && application.fullName) || "Review application"}</span>
                <span><span className="sr-only">Submitted </span><AdminDate value={application.submittedAt} /></span>
                <ChevronRight size={17} aria-hidden="true" />
              </Link>
            </li>)}
          </ul> : <div className={styles.emptyQueue}>
            <span className={styles.tile}><Inbox size={20} aria-hidden="true" /></span>
            <p>No pending applications.</p>
          </div>}
        </section>
        <section className={styles.panel}>
          <h2>Next published session</h2>
          <div className={styles.nextSession}>
            <span className={styles.tile}><CalendarDays size={20} aria-hidden="true" /></span>
            {next ? <div className={styles.summary}>
              <h3><Link href={`/admin/sessions/${next.id}`}>{next.title}</Link></h3>
              <p>{next.track.name} · Week {next.week}</p>
              <p><SessionTime session={next} /></p>
            </div> : <p>No upcoming published sessions.</p>}
          </div>
          <OverviewLink href={`/admin/sessions?cohort=${selected.id}`}>Manage sessions</OverviewLink>
        </section>
        <section className={styles.panel}>
          <h2>Review cohort work</h2>
          <nav aria-label="Cohort review tools" className={styles.tools}>
            {tools.map(({ label, href, icon: Icon }) => (
              <Link key={href} href={href}>
                <Icon size={18} aria-hidden="true" />{label}<ChevronRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </section>
      </div>
    </AdminPage>
  );
}
