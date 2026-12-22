import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fileDownload, RichDocumentView } from "@/components/ui/rich-document";
import { getReport } from "@/server/modules/reports/service";
import { idParam, memberEnrolments, readResource, requireMemberPage } from "../../data";
import { WorkspaceTime } from "../../learning";
import { panel, Workspace } from "../../workspace";

export const metadata: Metadata = { title: "Report" };

export default async function ReportPage({ params }: PageProps<"/app/reports/[reportId]">) {
  const id = idParam((await params).reportId);
  const account = await requireMemberPage(`/app/reports/${id}`);
  const report = await readResource(getReport(account.db, account.access, id));
  const cohort = (await memberEnrolments(account)).find((item) => item.cohort.id === report.cohortId);
  const { revision } = report;
  if (!revision || ("archivedAt" in report && report.archivedAt) ||
      report.visibility === "LEADERS" || (report.visibility === "COHORT" && !cohort)) notFound();

  return (
    <Workspace account={account} cohort={cohort} current="reports" title={revision.title}>
      <article className={`${panel} max-w-[74ch]`}>
        <div className="grid gap-2">
          <p className="text-sm text-muted">
            {report.kind === "SESSION" ? "Session report" : "Club report"}
            {revision.publishedAt && <> · Published <WorkspaceTime value={revision.publishedAt} /></>}
          </p>
          <p className="font-semibold">{revision.summary}</p>
        </div>
        <RichDocumentView document={revision.contentJson} files={revision.files} />
        {!!revision.files.length && (
          <section className="grid gap-2 border-t border-border pt-4">
            <h2>Attachments</h2>
            <ul className="m-0 list-disc pl-5">
              {revision.files.map((file) => <li key={file.id}>
                <a href={fileDownload(file.id)} className="inline-flex min-h-11 items-center underline">{file.name}</a>
              </li>)}
            </ul>
          </section>
        )}
      </article>
      <Link href="/app/reports" className="w-fit underline">Back to report library</Link>
    </Workspace>
  );
}
