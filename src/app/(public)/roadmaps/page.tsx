import type { Metadata } from "next";
import { Catalogue, CatalogueNavigation, CatalogueState, RoadmapCards } from "../catalogue";
import { readRoadmaps } from "../data";

export const metadata: Metadata = { title: "Roadmaps" };

export default async function RoadmapsPage({ searchParams }: PageProps<"/roadmaps">) {
  const { cursor } = await searchParams;
  const { data } = await readRoadmaps(12, cursor);

  return (
    <Catalogue title="Roadmaps" description="See what App Factory’s learning tracks cover, week by week.">
      {!data ? (
        <CatalogueState title="Listings unavailable">Roadmaps could not be loaded. Try again in a moment.</CatalogueState>
      ) : data.data.length ? (
        <section aria-labelledby="available-roadmaps">
          <h2 id="available-roadmaps" className="sr-only">Published roadmaps</h2>
          <RoadmapCards roadmaps={data.data} />
        </section>
      ) : (
        <CatalogueState title="No published roadmaps">Published learning tracks will appear here.</CatalogueState>
      )}
      <CatalogueNavigation href="/roadmaps" cursor={cursor} nextCursor={data?.nextCursor} related={{ href: "/cohorts", label: "View cohorts" }} />
    </Catalogue>
  );
}
