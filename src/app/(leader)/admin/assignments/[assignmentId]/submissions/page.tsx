import type { Metadata } from "next";
import Link from "next/link";
import { idParam, optionalId, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { submissionLabels } from "@/app/(member)/app/assignments/work-types";
import { ManualBadge } from "@/app/(member)/app/assignments/review-meta";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { getAssignment } from "@/server/modules/assignments/service";
import { listSubmissions } from "@/server/modules/assignments/submissions";
import { choice, requireLeaderPage, stringParam } from "../../../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks } from "../../../presentation";

export const metadata: Metadata = { title: "Assignment submissions" };
const statuses = Object.entries(submissionLabels).map(([value, label]) => ({ value: value as keyof typeof submissionLabels, label }));

export default async function AssignmentSubmissionsPage({ params, searchParams }: PageProps<"/admin/assignments/[assignmentId]/submissions">) {
  const id = idParam((await params).assignmentId);
  const root = `/admin/assignments/${id}`;
  const path = `${root}/submissions`;
  const { db, access } = await requireLeaderPage(path);
  const search = await searchParams;
  const cursor = stringParam(search.cursor, 512);
  const userId = optionalId(search.userId);
  const status = choice(search.status, statuses.map(({ value }) => value));
  const [assignment, queue] = await Promise.all([
    readResource(getAssignment(db, access, id)),
    readResource(listSubmissions(db, access, id, { userId, status, limit: 20, after: pageCursor(cursor) })),
  ]);
  const code = assignment.revision?.kind === "CODE";
  return <AdminPage current="assignments" cohortId={assignment.cohortId} title="Submissions" crumbs={[{ href: root, text: assignment.title }]}>
    {code && <div className="flex flex-wrap items-center gap-3"><ManualBadge />
      <p className="text-sm text-muted">Open a submitted attempt to comment on the code and leave a score.</p>
    </div>}
    <AdminFilters path={path}>
      <FilterSelect name="status" label="Status" value={status} options={statuses} />
      <label className="ui-field__label grid gap-1">Member ID
        <input name="userId" className="ui-control" size={25} maxLength={36} defaultValue={userId}
          title="Use a member ID from this queue or member management" pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}" />
      </label>
    </AdminFilters>
    <DataTable label="Assignment submissions" rows={queue.data} rowKey={(row) => row.id}
      empty="No submissions match these filters." columns={[
        { id: "member", label: "Member", rowHeader: true, cell: (row) => row.userId
          ? <Link href={`${path}?userId=${row.userId}`}>{row.displayName ?? row.userId}</Link> : "—" },
        { id: "attempt", label: "Attempt", numeric: true, cell: (row) => row.attemptNumber },
        { id: "submitted", label: "Submitted", cell: (row) => row.submittedAt ? <><WorkspaceTime value={row.submittedAt} />{row.isLate && " · Late"}</> : "—" },
        { id: "state", label: "Status", cell: (row) => submissionLabels[row.status] },
        { id: "score", label: "Score", numeric: true, cell: (row) => row.finalScore !== null ? `${row.finalScore} / ${row.maxScore}` : "—" },
        { id: "action", label: "Open", cell: (row) => code && !row.submittedAt ? <span className="text-muted">Private draft</span>
          : <Link href={`/admin/submissions/${row.id}`}>
          {row.status === "REVIEW_PENDING" || (code && row.status !== "GRADED") ? "Review" : "View"}<span className="sr-only"> attempt {row.attemptNumber} for {row.displayName ?? "member"}</span>
        </Link> },
      ]} />
    <PageLinks path={path} search={{ cursor, userId, status }} nextCursor={queue.nextCursor} />
  </AdminPage>;
}
