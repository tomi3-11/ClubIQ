import type { Metadata } from "next";
import { pageCursor } from "@/app/(public)/data";
import { listAssignments } from "@/server/modules/assignments/service";
import { idParam, pinnedRoadmaps, progressByAssignment, readResource, requireCohortPage, requireMemberPage, trackFilter, weekFilter } from "../../../data";
import { AssignmentList, Filters, WeekFilter } from "../../../learning";
import { PageLinks, Workspace } from "../../../workspace";

export const metadata: Metadata = { title: "Assignments" };

export default async function AssignmentsPage({ params, searchParams }: PageProps<"/app/cohorts/[cohortId]/assignments">) {
  const id = idParam((await params).cohortId);
  const path = `/app/cohorts/${id}/assignments`;
  const search = await searchParams;
  const account = await requireMemberPage(path, search);
  const cohort = await requireCohortPage(account, id);
  const tracks = (await pinnedRoadmaps(account, id)).map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const week = weekFilter(search.week);
  const status = search.status === "PUBLISHED" || search.status === "CLOSED" || search.status === "ARCHIVED" ? search.status : undefined;
  const cursor = typeof search.cursor === "string" ? search.cursor : undefined;
  const { data, nextCursor } = await readResource(listAssignments(account.db, account.access, id, {
    track, week, status, limit: 20, after: pageCursor(cursor), publishedOnly: true,
  }));
  const progress = await progressByAssignment(account, id, data.map((item) => item.id));
  return (
    <Workspace account={account} cohort={cohort} current="assignments" title="Assignments">
      <Filters path={path} tracks={tracks} track={track}>
        <WeekFilter value={week} />
        <label className="ui-field__label">
          Availability
          <select name="status" className="ui-control mt-1" defaultValue={status ?? ""}>
            <option value="">All assignments</option><option value="PUBLISHED">Published</option>
            <option value="CLOSED">Closed</option><option value="ARCHIVED">Archived</option>
          </select>
        </label>
      </Filters>
      {data.length ? <AssignmentList assignments={data} progress={progress} tracks={tracks} />
        : <p className="text-muted">{track || week || status ? "No assignments match these filters." : "No published assignments yet."}</p>}
      <PageLinks path={path} nextCursor={nextCursor} search={{ cursor, track, week: week?.toString(), status }} />
    </Workspace>
  );
}
