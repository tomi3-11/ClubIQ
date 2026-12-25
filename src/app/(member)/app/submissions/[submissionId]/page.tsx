import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { idParam, requireMemberPage } from "../../data";
import { WorkspaceTime } from "../../learning";
import { panel, Workspace } from "../../workspace";
import { EvaluationHistory } from "../../assignments/evaluation-results";
import { ManualEvaluation, SubmittedCode } from "../../assignments/manual-evaluation";
import { SubmissionSnapshot } from "../../assignments/submission-snapshot";
import { evaluationsForAttempt, ownWork } from "../../assignments/work-data";
import { submissionLabels } from "../../assignments/work-types";

export const metadata: Metadata = { title: "Submitted attempt" };

export default async function SubmissionPage({ params }: PageProps<"/app/submissions/[submissionId]">) {
  const id = idParam((await params).submissionId);
  const account = await requireMemberPage(`/app/submissions/${id}`);
  const { cohort, submission, pinnedRevision } = await ownWork(account, id);
  const path = `/app/assignments/${submission.assignmentId}`;
  if (submission.status === "DRAFT") redirect(`${path}/work/${id}`);
  if (pinnedRevision.kind === "CODE") {
    const history = await evaluationsForAttempt(account, id, true);
    return <Workspace account={account} cohort={cohort} current="assignments" title={pinnedRevision.title}>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link href={path} className="underline">Back to assignment</Link>
        <span>· Attempt {submission.attemptNumber} · Revision {pinnedRevision.revisionNumber}</span>
        {submission.submittedAt && <span>· Submitted <WorkspaceTime value={submission.submittedAt} /></span>}
        {submission.isLate && " · Late"}
        <Link className="underline sm:ml-auto" href="#evaluation">Go to evaluation</Link>
      </div>
      <SubmittedCode submission={submission} />
      <ManualEvaluation key={submission.version} submission={submission} maxScore={pinnedRevision.maxScore} />
      {history.entries.length > 0 && <details className={panel}>
        <summary className="cursor-pointer font-semibold">Previous automated results</summary>
        <EvaluationHistory initial={history.current} entries={history.entries} canAdvance={false} submitted />
      </details>}
    </Workspace>;
  }
  return (
    <Workspace account={account} cohort={cohort} current="assignments" title={pinnedRevision.title}>
      <Link href={path} className="w-fit underline">Back to assignment</Link>
      <section className={panel} aria-label="Attempt status">
        <h2>Attempt {submission.attemptNumber}</h2>
        <p role="status" className="font-semibold">{submissionLabels[submission.status]}</p>
        <p className="text-sm text-muted">Revision {pinnedRevision.revisionNumber}
          {submission.submittedAt && <> · Submitted <WorkspaceTime value={submission.submittedAt} /></>}
          {submission.isLate && " · Submitted late"}
        </p>
        {submission.finalScore !== null && <p className="font-semibold">Score {submission.finalScore} / {pinnedRevision.maxScore}</p>}
        {submission.status === "REVIEW_PENDING" && <p>Your assignment is saved and awaiting a leader’s review.</p>}
        {submission.feedback && <p className="whitespace-pre-wrap break-words">{submission.feedback}</p>}
      </section>
      <SubmissionSnapshot submission={submission} />
    </Workspace>
  );
}
