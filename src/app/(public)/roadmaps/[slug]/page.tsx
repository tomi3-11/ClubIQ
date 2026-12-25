import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { springIntake } from "@/shared/programme";
import { Catalogue, CatalogueState } from "../../catalogue";
import { readProgrammeRoadmaps, readRoadmap, readRoadmaps } from "../../data";
import { Curriculum } from "../curriculum";
import styles from "../../learning.module.css";

export async function generateMetadata({ params }: PageProps<"/roadmaps/[slug]">): Promise<Metadata> {
  const { data } = await readRoadmap((await params).slug);
  return { title: data?.title ?? "Roadmap", description: data?.summary };
}

export default async function RoadmapDetailPage({ params, searchParams }: PageProps<"/roadmaps/[slug]">) {
  const { slug } = await params;
  const { data: roadmap, notFound: missing } = await readRoadmap(slug);
  if (missing) notFound();
  if (!roadmap) return (
    <Catalogue title="Roadmap" description="Explore the published curriculum.">
      <CatalogueState title="Roadmap unavailable">This roadmap could not be loaded. Try again in a moment.</CatalogueState>
      <Link href="/roadmaps">Back to roadmaps</Link>
    </Catalogue>
  );

  const programme = slug === springIntake.studio.roadmap || slug === springIntake.dsa.roadmap;
  const { data } = await (programme ? readProgrammeRoadmaps() : readRoadmaps(12));
  return (
    <div className={styles.page}>
      <Curriculum roadmap={roadmap} choices={data?.data ?? []} phase={(await searchParams).phase} path={`/roadmaps/${slug}`} />
    </div>
  );
}
