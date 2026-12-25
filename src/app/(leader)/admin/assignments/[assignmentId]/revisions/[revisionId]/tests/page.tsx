import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { idParam, readResource } from "@/app/(member)/app/data";
import { getAssignment, getAssignmentRevision } from "@/server/modules/assignments/service";
import { readSuite } from "@/server/modules/evaluation/test-cases";
import { requireLeaderPage } from "../../../../../data";
import { AdminPage, StateLabel } from "../../../../../presentation";
import { TestSuiteEditor } from "../../../../test-suite-editor";

export const metadata: Metadata = { title: "Assignment test cases" };

export default async function AssignmentTestsPage({ params }: PageProps<"/admin/assignments/[assignmentId]/revisions/[revisionId]/tests">) {
  const values = await params;
  const assignmentId = idParam(values.assignmentId);
  const revisionId = idParam(values.revisionId);
  const root = `/admin/assignments/${assignmentId}`;
  const path = `${root}/revisions/${revisionId}`;
  const { db, access } = await requireLeaderPage(`${path}/tests`);
  const [assignment, revision] = await Promise.all([
    readResource(getAssignment(db, access, assignmentId)), readResource(getAssignmentRevision(db, access, revisionId)),
  ]);
  if (revision.assignmentId !== assignmentId || revision.kind !== "CODE") notFound();
  const suite = await readResource(readSuite(db, access, revisionId, randomUUID()));
  return <AdminPage current="assignments" cohortId={assignment.cohortId} title="Test cases" crumbs={[
    { href: root, text: assignment.title }, { href: path, text: `Revision ${revision.revisionNumber}` },
  ]}>
    <StateLabel value={revision.state} />
    <p>Samples appear in student instructions. Hidden inputs and expected outputs are visible on this audited page only.
      Examples are optional. Evaluation is manual only. No test cases will run.</p>
    <TestSuiteEditor initial={suite} revisionId={revisionId}
      editable={revision.state === "DRAFT" && assignment.lifecycle !== "ARCHIVED"} />
  </AdminPage>;
}
