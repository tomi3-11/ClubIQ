import type { Metadata } from "next";
import { pageCursor } from "@/app/(public)/data";
import { listAssignments } from "@/server/modules/assignments/service";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { idParam, pinnedRoadmaps, progressByAssignment, readResource, requireCohortPage, requireMemberPage, trackFilter, weekFilter } from "../../../data";
import { AssignmentList, AssignmentReleaseNote, Filters, WeekFilter } from "../../../learning";
import { PageLinks, panel, Workspace } from "../../../workspace";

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
  const filtered = Boolean(track || week || status || cursor);
  const awaitingRelease = !data.length && !filtered && cohort.status === "ACTIVE";
  const upcoming = awaitingRelease ? await readResource(listSessions(account.db, account.access, id, {
    limit: 1, status: "PLANNED", from: new Date(), earliestFirst: true, publishedOnly: true,
  })) : null;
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
        : awaitingRelease ? <section className={panel}><AssignmentReleaseNote enrolment={cohort} next={upcoming?.data[0]} /></section>
        : <p className="text-muted">{filtered ? "No assignments match these filters." : "No released assignments."}</p>}
      <PageLinks path={path} nextCursor={nextCursor} search={{ cursor, track, week: week?.toString(), status }} />
    </Workspace>
  );
}
