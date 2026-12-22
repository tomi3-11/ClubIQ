import type { Metadata } from "next";
import { readPages } from "@/app/(member)/app/data";
import { ButtonLink } from "@/components/ui/button";
import { listTracks } from "@/server/modules/curriculum/roadmaps";
import { requireLeaderPage } from "../../data";
import { AdminPage, panel } from "../../presentation";
import { NewRoadmapForm } from "../roadmap-actions";

export const metadata: Metadata = { title: "Create roadmap" };

export default async function NewRoadmap() {
  const account = await requireLeaderPage("/admin/roadmaps/new");
  const tracks = await readPages((filter) => listTracks(account.db, account.access, { ...filter, archived: false }));
  return (
    <AdminPage current="roadmaps" title="Create roadmap" crumbs={[{ href: "/admin/roadmaps", text: "Roadmaps" }]}>
      <section className={`${panel} max-w-3xl`}>
        {tracks.length ? <NewRoadmapForm tracks={tracks.map(({ id, name }) => ({ id, name }))} /> : <>
          <p>Create or restore a track before starting a roadmap.</p>
          <ButtonLink href="/admin/roadmaps?view=tracks" className="w-fit">Manage tracks</ButtonLink>
        </>}
      </section>
    </AdminPage>
  );
}
