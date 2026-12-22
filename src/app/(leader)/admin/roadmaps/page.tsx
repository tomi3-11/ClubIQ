import type { Metadata } from "next";
import Link from "next/link";
import { optionalId, readPages } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { listRoadmaps, listTracks } from "@/server/modules/curriculum/roadmaps";
import { ConfirmMutation } from "../actions";
import { requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";
import { TrackForm } from "./roadmap-actions";

export const metadata: Metadata = { title: "Roadmap library" };
const path = "/admin/roadmaps";

export default async function RoadmapLibrary({ searchParams }: PageProps<"/admin/roadmaps">) {
  const account = await requireLeaderPage(path);
  const query = await searchParams;
  const trackId = optionalId(query.track);
  const cursor = stringParam(query.cursor, 512);
  const showTracks = query.view === "tracks";
  const trackFilter = query.status === "active" ? false : query.status === "archived" ? true : undefined;
  const sidebar = (
    <nav aria-label="Curriculum library" className="flex flex-wrap gap-2">
      <Link className={`ui-button ui-button--${showTracks ? "outline" : "primary"}`} href={path}
        aria-current={!showTracks ? "page" : undefined}>Roadmaps</Link>
      <Link className={`ui-button ui-button--${showTracks ? "primary" : "outline"}`} href={`${path}?view=tracks`}
        aria-current={showTracks ? "page" : undefined}>Tracks</Link>
    </nav>
  );
  if (showTracks) {
    const { data, nextCursor } = await listTracks(account.db, account.access, { archived: trackFilter, after: pageCursor(cursor), limit: 20 });
    return (
      <AdminPage current="roadmaps" title="Tracks" action={<TrackForm />}>
        {sidebar}
        <AdminFilters path={path} reset={`${path}?view=tracks`}>
          <input type="hidden" name="view" value="tracks" />
          <FilterSelect name="status" label="Status" value={typeof query.status === "string" ? query.status : undefined}
            options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} />
        </AdminFilters>
        <DataTable label="Tracks" rows={data} rowKey={(row) => row.id} empty="No tracks match this view." columns={[
          { id: "name", label: "Track", rowHeader: true, cell: (row) => row.name },
          { id: "slug", label: "Slug", cell: (row) => row.slug },
          { id: "sort", label: "Order", numeric: true, cell: (row) => row.sortOrder },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.archivedAt ? "ARCHIVED" : "ACTIVE"} /> },
          { id: "actions", label: "Actions", cell: (row) => <div className="flex flex-wrap gap-2">
            <TrackForm track={row} />
            <ConfirmMutation label={row.archivedAt ? "Restore track" : "Archive track"}
              description={row.archivedAt ? "Make the track available for publication and cohort rollout." :
                "Hide this track’s public roadmaps and prevent new rollout. Existing cohort pins and sessions are retained."}
              path={`/admin/tracks/${row.id}`} method="PATCH" body={{ version: row.version, archived: !row.archivedAt }} />
          </div> },
        ]} />
        <PageLinks path={path} search={{ view: "tracks", status: stringParam(query.status), cursor }} nextCursor={nextCursor} />
      </AdminPage>
    );
  }
  const [tracks, roadmaps] = await Promise.all([
    readPages((filter) => listTracks(account.db, account.access, filter)),
    listRoadmaps(account.db, account.access, { trackId, revisionSummary: true, after: pageCursor(cursor), limit: 20 }),
  ]);
  return (
    <AdminPage current="roadmaps" title="Roadmap library" action={<ButtonLink href={`${path}/new`}>Create roadmap</ButtonLink>}>
      {sidebar}
      <AdminFilters path={path}>
        <FilterSelect name="track" label="Track" value={trackId}
          options={tracks.map(({ id, name }) => ({ value: id, label: name }))} />
      </AdminFilters>
      <DataTable label="Roadmap library" rows={roadmaps.data} rowKey={(row) => row.id} empty="No roadmaps match this view." columns={[
        { id: "title", label: "Roadmap", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.title}</Link> },
        { id: "track", label: "Track", cell: (row) => row.track.name },
        { id: "published", label: "Public revision", cell: (row) => {
          if (row.archivedAt || row.trackArchived) return "Archived";
          return row.currentRevision ? <div className="grid gap-1">
            <Link href={`/roadmaps/${row.slug}`}>Revision {row.currentRevision.revisionNumber} · {row.currentRevision.weekCount} weeks</Link>
            {row.currentPublicRevisionId && <span className="text-sm text-muted">Published</span>}
          </div> : "Unpublished";
        } },
        { id: "draft", label: "Draft", cell: (row) => row.draft ?
          <Link href={`${path}/${row.id}/revisions/${row.draft.id}`}>Draft revision {row.draft.revisionNumber}</Link> : "—" },
      ]} />
      <PageLinks path={path} search={{ track: trackId, cursor }} nextCursor={roadmaps.nextCursor} />
    </AdminPage>
  );
}
