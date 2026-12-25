import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { idParam, requireMemberPage } from "../../data";
import { WorkspaceTime } from "../../learning";
import { panel, Workspace } from "../../workspace";
import { AssignmentContent, AssignmentFacts } from "../assignment-content";
import { ManualBadge } from "../review-meta";
import { StartDraft } from "../start-draft";
import { assignmentForMember } from "../work-data";
import { submissionLabels } from "../work-types";

export const metadata: Metadata = { title: "Assignment" };

export default async function AssignmentPage({ params }: PageProps<"/app/assignments/[assignmentId]">) {
  const id = idParam((await params).assignmentId);
  const path = `/app/assignments/${id}`;
  const account = await requireMemberPage(path);
  const { scope, cohort, revision, attempts, submitted, blockingReason } = await assignmentForMember(account, id);
  const draft = attempts.find((item) => item.status === "DRAFT");
  const due = scope.row.dueAt?.toISOString() ?? null;
  return (
    <Workspace account={account} cohort={cohort} current="assignments" title={scope.row.title}>
      <nav aria-label="Assignment context" className="flex flex-wrap gap-2 text-sm text-muted">
        <Link href={`/app/cohorts/${scope.cohortId}/assignments?track=${scope.track.slug}&week=${scope.week}`}>{scope.track.name} · Week {scope.week}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/app/sessions/${scope.session.id}`}>{scope.session.title}</Link>
      </nav>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <article className={panel}>
          <AssignmentFacts revision={revision} due={due} allowLate={scope.row.allowLate} attempts={submitted} maximum={scope.row.maxAttempts} />
          <AssignmentContent revision={revision} />
        </article>
        <section className={panel}>
          <h2>My attempts</h2>
          {revision.kind === "CODE" && <div className="grid gap-2">
            <ManualBadge />
            <p className="text-sm text-muted">A club leader reads and scores your submitted code. Automated grading is off.</p>
          </div>}
          {blockingReason && <p className="text-muted">{blockingReason}</p>}
          {draft && <ButtonLink href={`${path}/work/${draft.id}`} className="w-fit">{blockingReason ? "View saved draft" : "Continue draft"}</ButtonLink>}
          {!draft && !blockingReason && <StartDraft assignmentId={id} languages={revision.allowedLanguages} />}
          {!attempts.length && <p className="text-muted">No attempts yet.</p>}
          <ul className="m-0 grid list-none gap-2 p-0">
            {attempts.filter((item) => item.status !== "DRAFT").map((item) => (
              <li key={item.id} className="grid gap-1 border-t border-border pt-3">
                <Link href={`/app/submissions/${item.id}`} className="font-semibold underline">
                  Attempt {item.attemptNumber}{revision.kind === "CODE" && item.status === "GRADED" && " · View review"}
                </Link>
                <p className="text-sm text-muted">{submissionLabels[item.status]}
                  {item.finalScore !== null && ` · ${item.finalScore} / ${revision.maxScore}`}
                </p>
                {item.submittedAt && <p className="text-sm"><WorkspaceTime value={item.submittedAt} /></p>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Workspace>
  );
}
