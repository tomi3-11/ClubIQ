import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { RichDocumentView } from "@/components/ui/rich-document";
import { getSession } from "@/server/modules/curriculum/sessions";
import { ConfirmMutation } from "../../actions";
import { cohortFor, requireLeaderPage, semestersFor } from "../../data";
import { AdminPage, panel, StateLabel } from "../../presentation";
import { ExportReport } from "../export-report";
import { ChangeReportAudience, CreateReportRevision } from "../report-actions";
import { leaderName, leaderReport, reportRevisions } from "../report-data";
import { audience } from "../report-display";

export const metadata: Metadata = { title: "Report revisions" };

export default async function ReportOverview({ params }: PageProps<"/admin/reports/[reportId]">) {
  const id = idParam((await params).reportId);
  const path = `/admin/reports/${id}`;
  const account = await requireLeaderPage(path);
  const [report, revisions] = await Promise.all([leaderReport(account, id), reportRevisions(account, id)]);
  const [session, cohort, semester, author] = await Promise.all([
    report.sessionId ? readResource(getSession(account.db, account.access, report.sessionId)) : undefined,
    report.cohortId ? cohortFor(account, report.cohortId) : undefined,
    report.semesterId ? semestersFor(account).then((semesters) => semesters.find((item) => item.id === report.semesterId)) : undefined,
    leaderName(account, report.authorUserId),
  ]);
  const latest = revisions[0];
  const published = report.revision;
  return (
    <AdminPage current="reports" cohortId={report.cohortId ?? undefined} title={published?.title ?? latest?.title ?? "Report"}
      crumbs={[{ href: "/admin/reports", text: "Reports" }]}
      action={<div className="flex flex-wrap gap-2">
        {!!revisions.length && <ExportReport path={`${path}/export`} publishedId={report.currentPublishedRevisionId}
          attendance={!!report.sessionId} revisions={revisions.map((row) => ({
            id: row.revisionId, label: `Revision ${row.revisionNumber} · ${row.state.toLowerCase()}`,
          }))} />}
        {!report.archivedAt && (report.draftRevisionId
          ? <ButtonLink href={`${path}/revisions/${report.draftRevisionId}`}>Open draft</ButtonLink> : <CreateReportRevision reportId={id} />)}
      </div>}>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={panel}>
          <div className="grid gap-2">
            <StateLabel value={report.archivedAt ? "ARCHIVED" : published ? "PUBLISHED" : latest?.state === "DRAFT" ? "DRAFT" : "UNPUBLISHED"} />
            <p className="text-sm">Audience · {audience[report.visibility]}{author && ` · Created by ${author}`}</p>
            {session && <Link href={`/admin/sessions/${session.id}`}>Session · {session.title}</Link>}
            {cohort && <Link href={`/admin/cohorts/${cohort.id}`}>Cohort · {cohort.name}</Link>}
            {semester && <p className="text-sm text-muted">Semester · {semester.name}</p>}
          </div>
          {published ? <article className="grid min-w-0 gap-3">
            <h2>Published revision {published.revisionNumber}</h2>
            <p className="font-semibold">{published.summary}</p>
            <RichDocumentView document={published.contentJson} files={published.files} />
          </article> : <p className="text-muted">No current published revision.</p>}
        </section>
        {!report.archivedAt && <section className={panel}>
          <h2>Publication settings</h2>
          <ChangeReportAudience id={id} version={report.version} initial={report.visibility} cohort={!!report.cohortId} />
          <div className="flex flex-wrap gap-2">
            {published && <ConfirmMutation label="Unpublish report" path={`${path}/unpublish`} body={{ version: report.version }}
              description="Remove member access to the published report and retain its revision history." />}
            <ConfirmMutation label="Archive report" path={`${path}/archive`} body={{ version: report.version }} danger
              description="Move the report out of the member library. Leaders can still read and export its revisions." />
          </div>
        </section>}
      </div>
      <DataTable label="Report revisions" rows={revisions} rowKey={(row) => row.revisionId} empty="No revisions to show."
        columns={[
          { id: "revision", label: "Revision", rowHeader: true, cell: (row) =>
            <Link href={`${path}/revisions/${row.revisionId}`}>Revision {row.revisionNumber}</Link> },
          { id: "title", label: "Title", cell: (row) => row.title },
          { id: "state", label: "State", cell: (row) => <StateLabel value={row.revisionId === report.currentPublishedRevisionId ? "CURRENT_PUBLISHED" : row.state} /> },
          { id: "published", label: "Published", cell: (row) => row.publishedAt ? <WorkspaceTime value={row.publishedAt} /> : "—" },
        ]} />
    </AdminPage>
  );
}
