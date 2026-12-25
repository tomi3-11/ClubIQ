import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSubmission } from "@/server/modules/assignments/submissions";
import { ownDraftFiles } from "@/server/modules/files/service";
import { idParam, readResource, requireMemberPage } from "../../../../data";
import { WorkspaceTime } from "../../../../learning";
import { panel, Workspace } from "../../../../workspace";
import { DraftWorkbench } from "../../../draft-workbench";
import { StartDraft } from "../../../start-draft";
import { SubmissionSnapshot } from "../../../submission-snapshot";
import { evaluationsForAttempt, ownWork, workCapabilities } from "../../../work-data";

export const metadata: Metadata = { title: "Assignment draft" };

export default async function DraftPage({ params }: PageProps<"/app/assignments/[assignmentId]/work/[submissionId]">) {
  const ids = await params;
  const assignmentId = idParam(ids.assignmentId);
  const submissionId = idParam(ids.submissionId);
  const assignmentPath = `/app/assignments/${assignmentId}`;
  const account = await requireMemberPage(`${assignmentPath}/work/${submissionId}`);
  const { scope, cohort, submission, attempts, pinnedRevision, revision, submitted, blockingReason } = await ownWork(account, submissionId, assignmentId);
  if (submission.status !== "DRAFT") redirect(`/app/submissions/${submission.id}`);
  const olderRevision = pinnedRevision.id !== revision.id;
  const due = scope.row.dueAt?.toISOString() ?? null;
  const context = (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      <Link href={assignmentPath} className="underline">Assignment details</Link>
      <span>· Draft attempt {submission.attemptNumber} · Revision {pinnedRevision.revisionNumber}</span>
      {due && <span>· Due <WorkspaceTime value={due} /></span>}
    </p>
  );
  if (blockingReason || olderRevision) {
    return (
      <Workspace account={account} cohort={cohort} current="assignments" title={pinnedRevision.title}>
        {context}
        <section className={panel}>
          <p>{blockingReason ?? "A newer revision is available. Update your draft before continuing."}</p>
          {!blockingReason && olderRevision && <StartDraft assignmentId={assignmentId} refreshRevision />}
        </section>
        <SubmissionSnapshot submission={submission} />
      </Workspace>
    );
  }
  const graded = revision.kind === "CODE" && attempts.find(attempt => attempt.status === "GRADED" && attempt.revisionId === revision.id);
  const [files, evaluations, previous] = await readResource(Promise.all([
    revision.requiredDeliverables.includes("pdf") ? ownDraftFiles(account.db, account.access, submissionId) : [],
    revision.kind === "CODE" ? evaluationsForAttempt(account, submissionId) : { entries: [], current: undefined },
    graded ? getSubmission(account.db, account.access, graded.id, true) : undefined,
  ]));
  const capabilities = workCapabilities();
  return (
    <Workspace account={account} cohort={cohort} current="assignments" title={revision.title}>
      {context}
      <DraftWorkbench key={submission.id} submission={submission} revision={revision} initialFiles={files}
        initialEvaluation={evaluations.current} evaluations={evaluations.entries} previous={previous} {...capabilities}
        due={due} allowLate={scope.row.allowLate}
        remaining={scope.row.maxAttempts === null ? null : scope.row.maxAttempts - submitted} />
    </Workspace>
  );
}
