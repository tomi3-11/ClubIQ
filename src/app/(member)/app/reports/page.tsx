import type { Metadata } from "next";
import Link from "next/link";
import { pageCursor } from "@/app/(public)/data";
import { listReports } from "@/server/modules/reports/service";
import { dateFilter, memberEnrolments, optionalId, readResource, requireMemberPage } from "../data";
import { Filters, ReportList } from "../learning";
import { PageLinks, Workspace } from "../workspace";

export const metadata: Metadata = { title: "Report library" };

export default async function ReportsPage({ searchParams }: PageProps<"/app/reports">) {
  const search = await searchParams;
  const path = "/app/reports";
  const account = await requireMemberPage(path, search);
  const enrolments = await memberEnrolments(account);
  const cohortId = optionalId(search.cohortId);
  const sessionId = optionalId(search.sessionId);
  const semesterId = optionalId(search.semesterId);
  const selected = enrolments.find((item) => item.cohort.id === cohortId);
  const from = dateFilter(search.from);
  const to = dateFilter(search.to, true);
  const dateError = !!(from && to && from >= to);
  const cursor = typeof search.cursor === "string" ? search.cursor : undefined;
  const { data, nextCursor } = dateError ? { data: [], nextCursor: null } : await readResource(listReports(account.db, account.access, {
    limit: 15, after: pageCursor(cursor), cohortId, sessionId, semesterId, from, to, publishedOnly: true,
  }));
  return (
    <Workspace account={account} cohort={selected} current="reports" title="Report library">
      {sessionId && <p className="text-sm text-muted">Showing reports for one session. <Link href={path}>Show all reports</Link></p>}
      {semesterId && <p className="text-sm text-muted">Showing reports for one semester. <Link href={path}>Show all reports</Link></p>}
      <Filters path={path}>
        {!!enrolments.length && (
          <label className="ui-field__label">
            Cohort
            <select name="cohortId" className="ui-control mt-1" defaultValue={selected?.cohort.id ?? ""}>
              <option value="">All visible reports</option>
              {enrolments.map(({ cohort }) => <option value={cohort.id} key={cohort.id}>{cohort.name}</option>)}
            </select>
          </label>
        )}
        {sessionId && <input type="hidden" name="sessionId" value={sessionId} />}
        {semesterId && <input type="hidden" name="semesterId" value={semesterId} />}
        <label className="ui-field__label">From (EAT)<input name="from" type="date" className="ui-control mt-1" defaultValue={from ? String(search.from) : ""} /></label>
        <label className="ui-field__label">Through (EAT)<input name="to" type="date" className="ui-control mt-1" defaultValue={to ? String(search.to) : ""} /></label>
      </Filters>
      {dateError ? <p role="alert">The end date must be on or after the start date.</p>
        : data.length ? <ReportList reports={data} /> : <p className="text-muted">No published reports match this view.</p>}
      <PageLinks path={path} nextCursor={nextCursor} search={{ cursor, cohortId, sessionId, semesterId,
        from: from ? String(search.from) : undefined, to: to ? String(search.to) : undefined }} />
    </Workspace>
  );
}
