import "server-only";
import { notFound } from "next/navigation";
import { ApiError } from "@/server/http/errors";
import { evaluatorConfig } from "@/server/integrations/evaluator/judge0";
import { uploadConfiguration } from "@/server/integrations/storage/private-blob";
import { assertWorkOpen, assignmentScope } from "@/server/modules/assignments/access";
import { assignmentRevision, revisionDto } from "@/server/modules/assignments/service";
import { getSubmission, listSubmissions } from "@/server/modules/assignments/submissions";
import { getEvaluation, listEvaluations } from "@/server/modules/evaluation/service";
import { readPages, readResource, requireCohortPage, type MemberAccount } from "../data";

export async function assignmentForMember(account: MemberAccount, id: string) {
  const scope = await readResource(assignmentScope(account.db, id));
  if (!scope.released || !scope.revision) notFound();
  const cohort = await requireCohortPage(account, scope.cohortId);
  const attempts = await readResource(readPages((filter) => listSubmissions(account.db, account.access, id, {
    ...filter, userId: account.me.user.id,
  })));
  const submitted = attempts.filter((item) => item.submittedAt !== null).length;
  let blockingReason: string | undefined;
  if (cohort.status !== "ACTIVE") blockingReason = "Your enrolment is read-only.";
  else {
    try {
      assertWorkOpen({ ...scope, lifecycle: cohort.cohort.lifecycle });
      if (scope.row.maxAttempts !== null && submitted >= scope.row.maxAttempts) {
        blockingReason = "You’ve used all available attempts.";
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "CONFLICT") blockingReason = error.message;
      else throw error;
    }
  }
  return { scope, cohort, revision: revisionDto(scope.revision), attempts, submitted, blockingReason };
}

export async function ownWork(account: MemberAccount, submissionId: string, assignmentId?: string) {
  const submission = await readResource(getSubmission(account.db, account.access, submissionId, true));
  if (assignmentId && submission.assignmentId !== assignmentId) notFound();
  const assignment = await assignmentForMember(account, submission.assignmentId);
  const revision = submission.revisionId === assignment.revision.id
    ? assignment.revision
    : revisionDto(await readResource(assignmentRevision(account.db, submission.revisionId)));
  if (revision.assignmentId !== submission.assignmentId || revision.state !== "PUBLISHED") notFound();
  return { ...assignment, submission, pinnedRevision: revision };
}

export async function evaluationsForAttempt(account: MemberAccount, submissionId: string, finalFirst = false) {
  const entries = await readResource(readPages((filter) => listEvaluations(account.db, account.access, submissionId, filter)));
  const chosen = (finalFirst ? entries.find((entry) => entry.kind === "FINAL") : undefined) ?? entries[0];
  return { entries, current: chosen ? await readResource(getEvaluation(account.db, account.access, chosen.id)) : undefined };
}

function configured(read: () => unknown) {
  try {
    read();
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.code === "UNAVAILABLE") return false;
    throw error;
  }
}

export function workCapabilities() {
  return { evaluator: configured(evaluatorConfig), uploads: configured(uploadConfiguration) };
}
