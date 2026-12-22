import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { idParam, readPages, readResource } from "@/app/(member)/app/data";
import { ButtonLink } from "@/components/ui/button";
import { RoadmapWeeks } from "@/components/ui/roadmap-weeks";
import { getRevision, getRoadmap, listTracks } from "@/server/modules/curriculum/roadmaps";
import { requireLeaderPage } from "../../../../data";
import { AdminDate, AdminPage, panel, StateLabel } from "../../../../presentation";
import { RevisionBuilder } from "../../../revision-builder";
import { CloneRoadmap } from "../../../roadmap-actions";

export const metadata: Metadata = { title: "Roadmap revision" };

export default async function RevisionPage({ params }: PageProps<"/admin/roadmaps/[roadmapId]/revisions/[revisionId]">) {
  const route = await params;
  const roadmapId = idParam(route.roadmapId);
  const revisionId = idParam(route.revisionId);
  const parent = `/admin/roadmaps/${roadmapId}`;
  const account = await requireLeaderPage(`${parent}/revisions/${revisionId}`);
  const revision = await readResource(getRevision(account.db, account.access, revisionId));
  if (revision.roadmapId !== roadmapId) notFound();
  const [roadmap, tracks] = await Promise.all([
    readResource(getRoadmap(account.db, account.access, roadmapId, { limit: 1, status: "DRAFT" })),
    readPages((filter) => listTracks(account.db, account.access, { ...filter, archived: false })),
  ]);
  const editable = !roadmap.archivedAt && tracks.some((track) => track.id === roadmap.trackId);
  const currentDraft = roadmap.revisions[0];
  return (
    <AdminPage current="roadmaps" title={revision.title} crumbs={[{ href: "/admin/roadmaps", text: "Roadmaps" },
      { href: parent, text: roadmap.title }]}
      action={revision.status === "PUBLISHED" && editable ? (currentDraft
        ? <ButtonLink href={`${parent}/revisions/${currentDraft.id}`}>Open draft</ButtonLink>
        : <CloneRoadmap roadmapId={roadmapId} revisionId={revisionId} />) : undefined}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <StateLabel value={roadmap.currentPublicRevisionId === revision.id ? "CURRENT_PUBLIC" : revision.status} />
        <p>Revision {revision.revisionNumber}{revision.publishedAt && <> · Published <AdminDate value={revision.publishedAt} /></>}</p>
      </div>
      {revision.status === "DRAFT" && editable ? <RevisionBuilder initial={revision} /> : (
        <>
          <section className={panel}>
            {revision.status === "DRAFT" && <p className="font-semibold">Restore the track to edit this draft.</p>}
            <p className="whitespace-pre-wrap">{revision.summary}</p>
            {!!revision.prerequisites.length && <div><h2>Prerequisites</h2><ul className="list-disc pl-5">
              {revision.prerequisites.map((item, index) => <li key={index}>{item}</li>)}
            </ul></div>}
          </section>
          <section className="grid gap-3" aria-label="Curriculum">
            {revision.weeks.length ? <RoadmapWeeks weeks={revision.weeks} showTemplateObjectives /> : <p>No weeks yet.</p>}
          </section>
        </>
      )}
    </AdminPage>
  );
}
