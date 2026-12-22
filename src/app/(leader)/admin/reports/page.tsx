import type { Metadata } from "next";
import Link from "next/link";
import { dateFilter, optionalId } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { listReports } from "@/server/modules/reports/service";
import { cohortsFor, requireLeaderPage, semestersFor, stringParam } from "../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";
import { ExportReport } from "./export-report";
import { audience } from "./report-display";

export const metadata: Metadata = { title: "Leadership reports" };
const path = "/admin/reports";

export default async function ReportsLibrary({ searchParams }: PageProps<"/admin/reports">) {
  const account = await requireLeaderPage(path);
  const search = await searchParams;
  const cohortId = optionalId(search.cohortId);
  const semesterId = optionalId(search.semesterId);
  const sessionId = optionalId(search.sessionId);
  const cursor = stringParam(search.cursor, 512);
  const from = dateFilter(search.from);
  const to = dateFilter(search.to, true);
  const rangeError = !!(from && to && (from >= to || to.getTime() - from.getTime() > 366 * 86400_000));
  const [cohorts, semesters, sessions, result] = await Promise.all([
    cohortsFor(account), semestersFor(account),
    cohortId ? listSessions(account.db, account.access, cohortId, { limit: 100 }) : undefined,
    rangeError ? undefined : listReports(account.db, account.access, { cohortId, semesterId, sessionId, from, to, limit: 20, after: pageCursor(cursor) }),
  ]);
  const rows = result?.data.flatMap((item) => "draftRevisionId" in item ? [item] : []) ?? [];
  const cohortNames = new Map(cohorts.map(({ id, name }) => [id, name]));
  const semesterNames = new Map(semesters.map(({ id, name }) => [id, name]));
  const sessionOptions = sessions?.data.map(({ id, title }) => ({ value: id, label: title })) ?? [];
  if (sessionId && !sessionOptions.some((item) => item.value === sessionId)) {
    sessionOptions.push({ value: sessionId, label: rows.find((row) => row.sessionId === sessionId)?.sessionTitle ?? "Selected session" });
  }
  return (
    <AdminPage current="reports" cohortId={cohortId} title="Reports" action={<div className="flex flex-wrap gap-2">
      {!rangeError && <ExportReport path="/admin/reports/export" filters={{ cohortId, semesterId, sessionId, from: from?.toISOString(), to: to?.toISOString() }} attendance />}
      <ButtonLink href={`${path}/new${sessionId ? `?session=${sessionId}` : cohortId ? `?cohort=${cohortId}` : ""}`}>New report</ButtonLink>
    </div>}>
      <AdminFilters path={path}>
        <FilterSelect name="semesterId" label="Semester" value={semesterId} options={semesters.map(({ id, name }) => ({ value: id, label: name }))} />
        <FilterSelect name="cohortId" label="Cohort" value={cohortId} options={cohorts.map(({ id, name }) => ({ value: id, label: name }))} />
        {!!sessionOptions.length && <FilterSelect name="sessionId" label="Session" value={sessionId} options={sessionOptions} />}
        <label className="ui-field__label grid gap-1">From (EAT)
          <input name="from" type="date" className="ui-control" defaultValue={from ? String(search.from) : ""} />
        </label>
        <label className="ui-field__label grid gap-1">Through (EAT)
          <input name="to" type="date" className="ui-control" defaultValue={to ? String(search.to) : ""} />
        </label>
      </AdminFilters>
      {sessions?.nextCursor && <p className="text-sm text-muted">The session filter lists the newest 100 sessions for this cohort. Older sessions link to their reports from the schedule.</p>}
      {rangeError ? <p role="alert">Choose an ordered date range of at most 366 days.</p> :
        <DataTable label="Leadership report library" rows={rows} rowKey={(row) => row.id} empty="No reports match this view." columns={[
          { id: "title", label: "Report", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.revision?.title ?? "Untitled report"}</Link> },
          { id: "kind", label: "Kind", cell: (row) => row.kind === "SESSION" ? "Session" : "General" },
          { id: "scope", label: "Scope", cell: (row) => row.sessionTitle ?? (row.cohortId ? cohortNames.get(row.cohortId) :
            row.semesterId ? semesterNames.get(row.semesterId) : "Club") },
          { id: "audience", label: "Audience", cell: (row) => audience[row.visibility] },
          { id: "state", label: "Publication", cell: (row) => <div className="grid gap-1">
            <StateLabel value={row.archivedAt ? "ARCHIVED" : row.currentPublishedRevisionId ? "PUBLISHED" : row.draftRevisionId ? "DRAFT" : "UNPUBLISHED"} />
            {row.currentPublishedRevisionId && row.draftRevisionId && !row.archivedAt && <p className="text-sm text-muted">Draft revision available</p>}
            {row.revision?.publishedAt && <AdminDate value={row.revision.publishedAt} />}
          </div> },
        ]} />}
      <PageLinks path={path} nextCursor={result?.nextCursor ?? null} search={{ cursor, cohortId, semesterId, sessionId,
        from: from ? String(search.from) : undefined, to: to ? String(search.to) : undefined }} />
    </AdminPage>
  );
}
