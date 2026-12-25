import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssignmentContent } from "@/app/(member)/app/assignments/assignment-content";
import { EvaluationHistory } from "@/app/(member)/app/assignments/evaluation-results";
import { SubmissionSnapshot } from "@/app/(member)/app/assignments/submission-snapshot";
import { idParam, readPages, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { Tabs } from "@/components/ui/disclosure";
import { getAssignmentRevision } from "@/server/modules/assignments/service";
import { getSubmission } from "@/server/modules/assignments/submissions";
import { getEvaluation, listEvaluations } from "@/server/modules/evaluation/service";
import { requireLeaderPage } from "../../data";
import { AdminPage, panel } from "../../presentation";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Review submission" };

export default async function ReviewSubmissionPage({ params }: PageProps<"/admin/submissions/[submissionId]">) {
  const id = idParam((await params).submissionId);
  const account = await requireLeaderPage(`/admin/submissions/${id}`);
  const { db, access } = account;
  const submission = await readResource(getSubmission(db, access, id));
  const revision = await readResource(getAssignmentRevision(db, access, submission.revisionId));
  if (revision.assignmentId !== submission.assignmentId) notFound();
  const code = revision.kind === "CODE";
  const entries = code && submission.submittedAt ? await readPages((filter) => listEvaluations(db, access, id, { ...filter, kind: "FINAL" })) : [];
  const evaluation = entries[0] ? await readResource(getEvaluation(db, access, entries[0].id)) : undefined;
  const root = `/admin/assignments/${submission.assignmentId}`;
  const reviewProps = { submission, revision, reviewerId: account.me.user.id, reviewerName: account.me.user.displayName };
  const instructions = <details className={panel}>
    <summary className="cursor-pointer font-semibold">Instructions and required deliverables</summary>
    <div className="mt-3"><AssignmentContent revision={revision} /></div>
  </details>;
  return <AdminPage current="assignments" title={code ? "Code review" : `Attempt ${submission.attemptNumber}`} crumbs={[
    { href: root, text: revision.title }, { href: `${root}/submissions`, text: "Submissions" },
  ]}>
    <p className="text-sm text-muted"><strong className="text-ink">{submission.displayName ?? "Member"}</strong>
      {code && ` · Attempt ${submission.attemptNumber}`} · Revision {revision.revisionNumber}
      {submission.submittedAt && <> · Submitted <WorkspaceTime value={submission.submittedAt} /></>}
      {submission.isLate && " · Late"}
    </p>
    {code ? <ReviewForm {...reviewProps}>
      {instructions}
      {entries.length > 0 && <details className={panel}>
        <summary className="cursor-pointer font-semibold">Previous automated results</summary>
        <EvaluationHistory key={submission.version} initial={evaluation} entries={entries} canAdvance={false} submitted />
      </details>}
    </ReviewForm> : <Tabs label="Submission sections" defaultValue="work" desktopColumns items={[
      { id: "work", label: "Work", content: <div className="grid min-w-0 gap-4">
        <SubmissionSnapshot submission={submission} />
        {instructions}
      </div> },
      { id: "review", label: "Review", content: <section className={panel}>
        <h2>Review</h2>
        <ReviewForm {...reviewProps} />
        {submission.status === "DRAFT" && <p>This is a student draft. It cannot be graded.</p>}
        {revision.rubricJson?.criteria.length ? <div className="grid gap-2">
          <h3>Rubric</h3>
          <ul className="m-0 grid list-none gap-3 p-0">
            {revision.rubricJson.criteria.map((item, index) => <li className="break-words" key={index}>
              <span className="font-semibold">{item.title}{item.maxPoints !== undefined && ` · ${item.maxPoints} points`}</span>
              <p>{item.description}</p>
            </li>)}
          </ul>
        </div> : null}
      </section> },
    ]} />}
  </AdminPage>;
}
