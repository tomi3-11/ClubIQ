import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { idParam, requireMemberPage } from "../../data";
import { WorkspaceTime } from "../../learning";
import { panel, Workspace } from "../../workspace";
import { EvaluationHistory } from "../../assignments/evaluation-results";
import { SubmissionSnapshot } from "../../assignments/submission-snapshot";
import { evaluationsForAttempt, ownWork, workCapabilities } from "../../assignments/work-data";
import { submissionLabels } from "../../assignments/work-types";

export const metadata: Metadata = { title: "Submitted attempt" };

export default async function SubmissionPage({ params }: PageProps<"/app/submissions/[submissionId]">) {
  const id = idParam((await params).submissionId);
  const account = await requireMemberPage(`/app/submissions/${id}`);
  const { cohort, submission, pinnedRevision } = await ownWork(account, id);
  const path = `/app/assignments/${submission.assignmentId}`;
  if (submission.status === "DRAFT") redirect(`${path}/work/${id}`);
  const evaluation = pinnedRevision.kind === "CODE" ? await evaluationsForAttempt(account, id, true) : undefined;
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
        {submission.status === "EVALUATION_FAILED" && <p>The evaluation service couldn’t complete this attempt. Your submission is saved.</p>}
        {submission.feedback && <p className="whitespace-pre-wrap break-words">{submission.feedback}</p>}
      </section>
      {evaluation && <section className={panel}>
        <h2>Evaluation</h2>
        <EvaluationHistory key={submission.version} initial={evaluation.current} entries={evaluation.entries}
          canAdvance={cohort.status === "ACTIVE" && workCapabilities().evaluator} submitted />
      </section>}
      <SubmissionSnapshot submission={submission} />
    </Workspace>
  );
}
