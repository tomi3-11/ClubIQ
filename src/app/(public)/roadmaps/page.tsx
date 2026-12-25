import type { Metadata } from "next";
import { springIntake } from "@/shared/programme";
import { CatalogueNavigation, CatalogueState, RoadmapCards } from "../catalogue";
import { readProgrammeRoadmaps, readRoadmap, readRoadmaps } from "../data";
import { Curriculum, GuideLinks } from "./curriculum";
import styles from "../learning.module.css";

export const metadata: Metadata = {
  title: "Roadmaps",
  description: "Explore the weekly activities, practice problems and reviews for Friday Studio and Wednesday LeetCode and DSA.",
};

export default async function RoadmapsPage({ searchParams }: PageProps<"/roadmaps">) {
  const { cursor, phase } = await searchParams;
  const [{ data }, programme] = await Promise.all([readRoadmaps(12, cursor), readProgrammeRoadmaps()]);
  const guides = programme.data?.data ?? [];
  const first = guides.find(item => item.slug === springIntake.studio.roadmap) ?? guides[0];
  const active = !cursor && first ? (await readRoadmap(first.slug)).data : undefined;
  const others = data?.data.filter(item => !active || !guides.some(guide => guide.slug === item.slug));
  return (
    <div className={styles.page}>
      {active ? <Curriculum roadmap={active} choices={guides} phase={phase} path="/roadmaps" /> : (
        <header className={styles.hero}>
          <p className={styles.label}>App Factory</p>
          <h1>Roadmaps</h1>
          <p className={styles.lead}>Explore the published activities, learning goals and reviews for each week.</p>
        </header>
      )}
      {!data ? <CatalogueState title="Listings unavailable">Roadmaps could not be loaded. Try again in a moment.</CatalogueState>
        : others?.length ? (
          <section aria-labelledby="available-roadmaps">
            <h2 id="available-roadmaps" className="mb-6">{active ? "Other published roadmaps" : "Published tracks"}</h2>
            <RoadmapCards roadmaps={others} />
          </section>
        ) : !active && <CatalogueState title="No published roadmaps">Published learning tracks will appear here.</CatalogueState>}
      {!active && <GuideLinks guides={guides} unavailable={programme.unavailable} />}
      {(!active || data?.nextCursor) && <CatalogueNavigation href="/roadmaps" cursor={cursor} nextCursor={data?.nextCursor}
        related={{ href: "/cohorts", label: "View cohorts" }} />}
    </div>
  );
}
