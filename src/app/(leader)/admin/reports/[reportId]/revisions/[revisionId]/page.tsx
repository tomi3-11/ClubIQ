import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { idParam, readResource } from "@/app/(member)/app/data";
import { ButtonLink } from "@/components/ui/button";
import { fileDownload, RichDocumentView } from "@/components/ui/rich-document";
import { getSession } from "@/server/modules/curriculum/sessions";
import { reportDraftImages } from "@/server/modules/files/service";
import { getReportRevision } from "@/server/modules/reports/service";
import { requireLeaderPage } from "../../../../data";
import { AdminDate, AdminPage, panel, StateLabel } from "../../../../presentation";
import { ExportReport } from "../../../export-report";
import { CreateReportRevision } from "../../../report-actions";
import { imageUploadsEnabled, leaderName, leaderReport } from "../../../report-data";
import { audience } from "../../../report-display";
import { ReportEditor } from "../../../report-editor";

export const metadata: Metadata = { title: "Report revision" };

export default async function ReportRevisionPage({ params }: PageProps<"/admin/reports/[reportId]/revisions/[revisionId]">) {
  const route = await params;
  const id = idParam(route.reportId);
  const revisionId = idParam(route.revisionId);
  const parent = `/admin/reports/${id}`;
  const account = await requireLeaderPage(`${parent}/revisions/${revisionId}`);
  const [report, revision] = await Promise.all([
    leaderReport(account, id), readResource(getReportRevision(account.db, account.access, revisionId)),
  ]);
  if (revision.reportId !== id) notFound();
  const editable = revision.state === "DRAFT" && !report.archivedAt;
  const [images, session, author] = await Promise.all([
    editable ? reportDraftImages(account.db, account.access, id) : [],
    report.sessionId ? readResource(getSession(account.db, account.access, report.sessionId)) : undefined,
    revision.authoredByUserId ? leaderName(account, revision.authoredByUserId) : undefined,
  ]);
  return (
    <AdminPage current="reports" cohortId={report.cohortId ?? undefined} title={editable ? "Edit report draft" : revision.title}
      crumbs={[{ href: "/admin/reports", text: "Reports" }, { href: parent, text: `Report revisions` }]}
      action={!editable && <div className="flex flex-wrap gap-2">
        <ExportReport path={`${parent}/export`} revisions={[{ id: revisionId, label: `Revision ${revision.revisionNumber}` }]} attendance={!!session} />
        {!report.archivedAt && (report.draftRevisionId
          ? <ButtonLink href={`${parent}/revisions/${report.draftRevisionId}`}>Open draft</ButtonLink> : <CreateReportRevision reportId={id} />)}
      </div>}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StateLabel value={report.archivedAt ? "ARCHIVED" : revision.state ?? "DRAFT"} />
        {session && <Link href={`/admin/sessions/${session.id}`}>{session.title}</Link>}
        {author && <p>Author · {author}</p>}
      </div>
      {editable ? <ReportEditor initial={revision} images={images} uploads={imageUploadsEnabled()}
        visibility={report.visibility} sessionTitle={session?.title} /> :
        <article className={`${panel} max-w-[74ch]`}>
          <p className="text-sm text-muted">Revision {revision.revisionNumber} · {audience[report.visibility]}
            {revision.publishedAt && <> · Published <AdminDate value={revision.publishedAt} /></>}</p>
          <p className="font-semibold">{revision.summary}</p>
          <RichDocumentView document={revision.contentJson} files={revision.files} />
          {!!revision.files.length && <div className="border-t border-border pt-3"><h2>Attachments</h2>
            <ul className="list-disc pl-5">
              {revision.files.map((file) => <li key={file.id}><a href={fileDownload(file.id)}>{file.name}</a></li>)}
            </ul></div>}
        </article>}
    </AdminPage>
  );
}
