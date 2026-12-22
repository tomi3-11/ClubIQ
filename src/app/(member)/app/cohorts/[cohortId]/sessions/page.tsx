import type { Metadata } from "next";
import { pageCursor } from "@/app/(public)/data";
import { listSessions } from "@/server/modules/curriculum/sessions";
import { dateFilter, idParam, pinnedRoadmaps, readResource, requireCohortPage, requireMemberPage, trackFilter, weekFilter } from "../../../data";
import { Filters, SessionList, WeekFilter } from "../../../learning";
import { PageLinks, Workspace } from "../../../workspace";

export const metadata: Metadata = { title: "Sessions" };

export default async function SessionsPage({ params, searchParams }: PageProps<"/app/cohorts/[cohortId]/sessions">) {
  const id = idParam((await params).cohortId);
  const path = `/app/cohorts/${id}/sessions`;
  const search = await searchParams;
  const account = await requireMemberPage(path, search);
  const cohort = await requireCohortPage(account, id);
  const tracks = (await pinnedRoadmaps(account, id)).map(({ track }) => track);
  const track = trackFilter(search.track, tracks);
  const week = weekFilter(search.week);
  const status = search.status === "PLANNED" || search.status === "COMPLETED" || search.status === "CANCELLED" ? search.status : undefined;
  const start = dateFilter(search.from);
  const end = dateFilter(search.to, true);
  const dateError = !!(start && end && start >= end);
  const past = search.schedule === "past" || (cohort.status === "COMPLETED" && search.schedule !== "upcoming");
  const now = new Date();
  const from = start ?? (past || end ? undefined : now);
  const to = end ?? (past && !start ? now : undefined);
  const cursor = typeof search.cursor === "string" ? search.cursor : undefined;
  const { data, nextCursor } = dateError ? { data: [], nextCursor: null } :
    await readResource(listSessions(account.db, account.access, id, {
      track, week, status, from, to, after: pageCursor(cursor), limit: 18, earliestFirst: !past, publishedOnly: true,
    }));
  return (
    <Workspace account={account} cohort={cohort} current="sessions" title="Sessions">
      <Filters path={path} tracks={tracks} track={track}>
        <WeekFilter value={week} />
        <label className="ui-field__label">
          Schedule
          <select name="schedule" className="ui-control mt-1" defaultValue={past ? "past" : "upcoming"}>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
        </label>
        <label className="ui-field__label">
          Status
          <select name="status" className="ui-control mt-1" defaultValue={status ?? ""}>
            <option value="">All statuses</option><option value="PLANNED">Planned</option>
            <option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option>
          </select>
        </label>
        <label className="ui-field__label">From (EAT)<input name="from" type="date" className="ui-control mt-1" defaultValue={start ? String(search.from) : ""} /></label>
        <label className="ui-field__label">Through (EAT)<input name="to" type="date" className="ui-control mt-1" defaultValue={end ? String(search.to) : ""} /></label>
      </Filters>
      {dateError ? <p role="alert">The end date must be on or after the start date.</p>
        : data.length ? <SessionList sessions={data} /> : <p className="text-muted">No sessions match this schedule and filters.</p>}
      <PageLinks path={path} nextCursor={nextCursor} search={{ cursor, track, week: week?.toString(), status,
        schedule: past ? "past" : "upcoming", from: start ? String(search.from) : undefined, to: end ? String(search.to) : undefined }} />
    </Workspace>
  );
}
