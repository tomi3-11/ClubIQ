import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { optionalId, readPages, readResource } from "@/app/(member)/app/data";
import { Button } from "@/components/ui/button";
import { getSession, listSessions } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { cohortsFor, requireLeaderPage, semestersFor } from "../../data";
import { AdminPage, FilterSelect, panel } from "../../presentation";
import { CreateReportForm } from "../report-actions";

export const metadata: Metadata = { title: "Create report" };
const path = "/admin/reports/new";

export default async function NewReport({ searchParams }: PageProps<"/admin/reports/new">) {
  const query = await searchParams;
  const requestedSession = optionalId(query.session);
  const requestedCohort = optionalId(query.cohort);
  const returnTo = requestedSession ? `${path}?session=${requestedSession}` : requestedCohort ? `${path}?cohort=${requestedCohort}` : path;
  const account = await requireLeaderPage(returnTo);
  const [cohorts, semesters, session] = await Promise.all([
    cohortsFor(account), semestersFor(account), requestedSession ? readResource(getSession(account.db, account.access, requestedSession)) : undefined,
  ]);
  if (session) {
    const existing = await listReports(account.db, account.access, { sessionId: session.id, limit: 1 });
    if (existing.data[0]) redirect(`/admin/reports/${existing.data[0].id}`);
  }
  const cohortId = session?.cohortId ?? cohorts.find((item) => item.id === requestedCohort)?.id;
  const sessions = !session && cohortId ? (await readPages((filter) => listSessions(account.db, account.access, cohortId, filter)))
    .filter((item) => item.status !== "CANCELLED") : [];
  return (
    <AdminPage current="reports" cohortId={cohortId} title="Create report" crumbs={[{ href: "/admin/reports", text: "Reports" }]}>
      {session?.status === "CANCELLED" ? <section className={panel}>
        <p>New reports cannot be created for a cancelled session.</p>
        <Link href={`/admin/sessions/${session.id}`}>Back to session</Link>
      </section> : (
        <>
          {!session && !!cohorts.length && <details open={!!requestedCohort} className={`${panel} max-w-3xl`}>
            <summary className="w-fit cursor-pointer font-semibold">Find a session for this report</summary>
            <form method="get" action={path} className="mt-3 flex flex-wrap items-end gap-3">
              <FilterSelect name="cohort" label="Session cohort" value={cohortId} required all="Select a cohort"
                options={cohorts.map(({ id, name }) => ({ value: id, label: name }))} />
              <Button type="submit" variant="outline">Load sessions</Button>
              {cohortId && !sessions.length && <p className="text-muted">No available sessions in this cohort.</p>}
            </form>
          </details>}
          <section className={`${panel} max-w-3xl`}>
            <CreateReportForm cohortId={cohortId} sessionMode={!!requestedCohort && sessions.length > 0}
              cohorts={cohorts.map(({ id, name, semesterId }) => ({ id, name, semesterId }))}
              semesters={semesters.map(({ id, name }) => ({ id, name }))}
              sessions={sessions.map(({ id, title }) => ({ id, name: title }))}
              session={session ? { id: session.id, name: session.title } : undefined} />
          </section>
        </>
      )}
    </AdminPage>
  );
}
