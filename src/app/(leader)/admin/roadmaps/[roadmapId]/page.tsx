import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readPages, readResource } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { getRoadmap, listTracks } from "@/server/modules/curriculum/roadmaps";
import { ConfirmMutation } from "../../actions";
import { requireLeaderPage, stringParam } from "../../data";
import { AdminDate, AdminPage, PageLinks, panel, StateLabel } from "../../presentation";
import { CloneRoadmap } from "../roadmap-actions";

export const metadata: Metadata = { title: "Roadmap revisions" };

export default async function RoadmapDetail({ params, searchParams }: PageProps<"/admin/roadmaps/[roadmapId]">) {
  const id = idParam((await params).roadmapId);
  const path = `/admin/roadmaps/${id}`;
  const account = await requireLeaderPage(path);
  const cursor = stringParam((await searchParams).cursor, 512);
  const [roadmap, draft, tracks] = await Promise.all([
    readResource(getRoadmap(account.db, account.access, id, { after: pageCursor(cursor), limit: 20 })),
    readResource(getRoadmap(account.db, account.access, id, { limit: 1, status: "DRAFT" })),
    readPages((filter) => listTracks(account.db, account.access, filter)),
  ]);
  const track = tracks.find((item) => item.id === roadmap.trackId);
  const editable = !!track && !track.archivedAt && !roadmap.archivedAt;
  const currentDraft = draft.revisions[0];
  return (
    <AdminPage current="roadmaps" title={roadmap.title} crumbs={[{ href: "/admin/roadmaps", text: "Roadmaps" }]}
      action={currentDraft ? <ButtonLink href={`${path}/revisions/${currentDraft.id}`}>Open draft</ButtonLink>
        : editable ? <CloneRoadmap roadmapId={id} /> : undefined}>
      <section className={panel}>
        <p className="text-sm font-semibold text-primary">{track?.name ?? "Track"}{!editable && " · Archived"}</p>
        <p className="text-muted">{roadmap.summary}</p>
        <div className="flex flex-wrap gap-2">
          {roadmap.currentPublicRevisionId && editable && <ButtonLink href={`/roadmaps/${roadmap.slug}`} variant="outline">Preview public roadmap</ButtonLink>}
          {roadmap.currentPublicRevisionId && <ConfirmMutation label="Unpublish roadmap" path={`${path}/unpublish`}
            body={{ version: roadmap.version }} description="Remove the public listing. Published revisions remain available to their pinned cohorts." />}
        </div>
      </section>
      <DataTable label="Roadmap revisions" rows={roadmap.revisions} rowKey={(row) => row.id} empty="No revisions on this page."
        columns={[
          { id: "revision", label: "Revision", rowHeader: true, cell: (row) => <Link href={`${path}/revisions/${row.id}`}>Revision {row.revisionNumber}</Link> },
          { id: "title", label: "Title", cell: (row) => row.title },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.id === roadmap.currentPublicRevisionId ? "CURRENT_PUBLIC" : row.status} /> },
          { id: "published", label: "Published", cell: (row) => row.publishedAt ? <AdminDate value={row.publishedAt} /> : "—" },
        ]} />
      <PageLinks path={path} search={{ cursor }} nextCursor={roadmap.revisionsNextCursor} />
    </AdminPage>
  );
}
