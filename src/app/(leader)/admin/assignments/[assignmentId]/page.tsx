import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { getAssignment, listAssignmentRevisions } from "@/server/modules/assignments/service";
import { getSession } from "@/server/modules/curriculum/sessions";
import { ConfirmMutation } from "../../actions";
import { requireLeaderPage, stringParam } from "../../data";
import { AdminPage, PageLinks, panel, StateLabel } from "../../presentation";
import { AssignmentActions } from "../assignment-actions";
import { EditSchedule } from "../schedule-fields";

export const metadata: Metadata = { title: "Assignment overview" };

export default async function AssignmentOverview({ params, searchParams }: PageProps<"/admin/assignments/[assignmentId]">) {
  const id = idParam((await params).assignmentId);
  const path = `/admin/assignments/${id}`;
  const account = await requireLeaderPage(path);
  const cursor = stringParam((await searchParams).cursor, 512);
  const [assignment, revisions] = await Promise.all([
    readResource(getAssignment(account.db, account.access, id)),
    readResource(listAssignmentRevisions(account.db, account.access, id, { limit: 20, after: pageCursor(cursor) })),
  ]);
  const session = await readResource(getSession(account.db, account.access, assignment.sessionId));
  const archived = assignment.lifecycle === "ARCHIVED";
  return (
    <AdminPage current="assignments" cohortId={assignment.cohortId} title={assignment.title} crumbs={[
      { href: `/admin/assignments?cohort=${assignment.cohortId}`, text: "Assignments" },
      { href: `/admin/sessions/${session.id}`, text: session.title },
    ]} action={<ButtonLink href={`${path}/submissions`} variant="outline">Submissions</ButtonLink>}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={panel}>
          <h2>Schedule</h2>
          {archived ? <dl className="grid gap-2">
            <div><dt className="font-semibold">Release</dt><dd>{assignment.publishAt ? <WorkspaceTime value={assignment.publishAt} /> : "Unscheduled"}</dd></div>
            <div><dt className="font-semibold">Deadline</dt><dd>{assignment.dueAt ? <WorkspaceTime value={assignment.dueAt} /> : "No deadline"}</dd></div>
            <div><dt className="font-semibold">Late submissions</dt><dd>{assignment.allowLate ? "Allowed" : "Closed at deadline"}</dd></div>
            <div><dt className="font-semibold">Maximum attempts</dt><dd>{assignment.maxAttempts ?? "No assignment-specific cap"}</dd></div>
          </dl> : <EditSchedule assignment={assignment} />}
        </section>
        <section className={panel}>
          <h2>Assignment status</h2>
          <StateLabel value={assignment.lifecycle} />
          <p>{session.track.name} · Week {session.week}</p>
          {session.visibility === "DRAFT" && <p>Students can see this assignment once its session and revision are published and the release time arrives.</p>}
          {assignment.hasFinalAttempts && <p>Final attempts exist. Create a new assignment for changes to the instructions or scoring.</p>}
          <div className="flex flex-wrap gap-2">
            {!archived && assignment.draftRevisionId && <ButtonLink href={`${path}/revisions/${assignment.draftRevisionId}`}>Edit draft</ButtonLink>}
            {!archived && !assignment.draftRevisionId && assignment.currentRevisionId && !assignment.hasFinalAttempts && <AssignmentActions path={path} />}
            {assignment.lifecycle === "PUBLISHED" && <ConfirmMutation label="Close assignment" path={`${path}/transition`}
              body={{ version: assignment.version, lifecycle: "CLOSED" }}
              description="Stop new work and keep submitted attempts and grades available." />}
            {assignment.lifecycle === "CLOSED" && <ConfirmMutation label="Reopen assignment" path={`${path}/transition`}
              body={{ version: assignment.version, lifecycle: "PUBLISHED" }}
              description="Allow eligible students to work again, subject to the deadline and attempt rules." />}
            {!archived && <ConfirmMutation label="Archive assignment" path={`${path}/transition`} danger
              body={{ version: assignment.version, lifecycle: "ARCHIVED" }}
              description="Stop new work and retain revisions, submissions and grades." />}
          </div>
        </section>
      </div>
      <section className={panel}>
        <h2>Revisions</h2>
        <DataTable label="Assignment revisions" rows={revisions.data} rowKey={(row) => row.id} empty="No revisions."
          columns={[
            { id: "revision", label: "Revision", rowHeader: true, cell: (row) => <Link href={`${path}/revisions/${row.id}`}>Revision {row.revisionNumber}</Link> },
            { id: "title", label: "Title", cell: (row) => row.title },
            { id: "state", label: "Status", cell: (row) => <><StateLabel value={row.state} />{row.id === assignment.currentRevisionId && " · Current"}</> },
          ]} />
        <PageLinks path={path} search={{ cursor }} nextCursor={revisions.nextCursor} />
        <Link className="w-fit underline" href={`/admin/cohorts/${assignment.cohortId}/progress`}>Cohort progress</Link>
      </section>
    </AdminPage>
  );
}
