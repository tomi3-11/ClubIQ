import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AssignmentContent } from "@/app/(member)/app/assignments/assignment-content";
import { workCapabilities } from "@/app/(member)/app/assignments/work-data";
import { idParam, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ButtonLink } from "@/components/ui/button";
import { getAssignment, getAssignmentRevision } from "@/server/modules/assignments/service";
import { assignmentSamples } from "@/server/modules/evaluation/test-cases";
import { requireLeaderPage } from "../../../../data";
import { AdminPage, panel, StateLabel } from "../../../../presentation";
import { AssignmentEditor } from "../../../assignment-editor";

export const metadata: Metadata = { title: "Assignment revision" };

export default async function AssignmentRevisionPage({ params }: PageProps<"/admin/assignments/[assignmentId]/revisions/[revisionId]">) {
  const values = await params;
  const assignmentId = idParam(values.assignmentId);
  const revisionId = idParam(values.revisionId);
  const root = `/admin/assignments/${assignmentId}`;
  const path = `${root}/revisions/${revisionId}`;
  const { db, access } = await requireLeaderPage(path);
  const [assignment, revision] = await Promise.all([
    readResource(getAssignment(db, access, assignmentId)), readResource(getAssignmentRevision(db, access, revisionId)),
  ]);
  if (revision.assignmentId !== assignmentId) notFound();
  const editable = revision.state === "DRAFT" && assignment.lifecycle !== "ARCHIVED";
  const initial = revision.kind === "CODE" && revision.state === "DRAFT"
    ? { ...revision, publicExamples: await assignmentSamples(db, access, revisionId) } : revision;

  return <AdminPage current="assignments" cohortId={assignment.cohortId} title={revision.title} crumbs={[{ href: root, text: "Assignment overview" }]}
    action={revision.kind === "CODE" && <ButtonLink href={`${path}/tests`} variant="outline">Manage test cases</ButtonLink>}>
    <div className="flex flex-wrap items-center gap-3">
      <StateLabel value={revision.state} /><p>Revision {revision.revisionNumber}</p>
      {assignment.dueAt ? <p>Due <WorkspaceTime value={assignment.dueAt} /></p> : <p>No deadline</p>}
    </div>
    {editable ? <AssignmentEditor initial={initial} assignmentPath={root} evaluator={workCapabilities().evaluator}
      hasFinalAttempts={!!assignment.hasFinalAttempts} /> : <article className={panel}><AssignmentContent revision={initial} /></article>}
  </AdminPage>;
}
