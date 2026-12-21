import { ArrowLeft, ArrowUpRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Catalogue, CatalogueState } from "../../catalogue";
import { readRoadmap } from "../../data";
import { OpenLinkedWeek } from "./week-links";

const dateFormat = new Intl.DateTimeFormat("en-KE", { dateStyle: "long", timeZone: "Africa/Nairobi" });

export async function generateMetadata({ params }: PageProps<"/roadmaps/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await readRoadmap(slug);
  return { title: data?.title ?? "Roadmap", description: data?.summary };
}

export default async function RoadmapDetailPage({ params }: PageProps<"/roadmaps/[slug]">) {
  const { slug } = await params;
  const { data: roadmap, notFound: missing } = await readRoadmap(slug);
  if (missing) notFound();

  if (!roadmap) {
    return (
      <Catalogue title="Roadmap" description="Explore the published curriculum.">
        <CatalogueState title="Roadmap unavailable">This roadmap could not be loaded. Try again in a moment.</CatalogueState>
        <Link href="/roadmaps">Back to roadmaps</Link>
      </Catalogue>
    );
  }

  return (
    <div className="mx-auto grid max-w-public gap-8 px-page py-section">
      <Link href="/roadmaps" className="inline-flex min-h-11 w-fit items-center gap-2 font-semibold">
        <ArrowLeft size={17} aria-hidden="true" /> All roadmaps
      </Link>
      <header className="grid gap-3">
        <p className="text-sm font-semibold text-primary">{roadmap.track.name}</p>
        <h1 className="display-title">{roadmap.title}</h1>
        <p className="max-w-[65ch] text-muted">{roadmap.summary}</p>
        {roadmap.currentRevision.publishedAt && (
          <p className="text-sm text-muted">
            Revision {roadmap.currentRevision.revisionNumber} · Published{" "}
            <time dateTime={roadmap.currentRevision.publishedAt}>
              {dateFormat.format(new Date(roadmap.currentRevision.publishedAt))}
            </time>
          </p>
        )}
      </header>
      {roadmap.prerequisites.length > 0 && (
        <section aria-labelledby="prerequisites" className="grid gap-2 rounded-editorial-card bg-sage p-5">
          <h2 id="prerequisites">Prerequisites</h2>
          <ul className="m-0 list-disc pl-5">
            {roadmap.prerequisites.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </section>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
        <nav aria-label="Roadmap weeks" className="rounded-editorial-card border border-border bg-surface p-5">
          <ul className="m-0 grid list-none gap-2 p-0">
            {roadmap.weeks.map((week) => (
              <li key={week.id}>
                <a href={`#week-${week.weekNumber}`} className="flex min-h-11 items-center gap-2 text-sm">
                  <span className="font-semibold">Week {week.weekNumber}</span>
                  <span className="min-w-0 text-muted">{week.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <section className="grid gap-3" aria-labelledby="weekly-curriculum">
          <h2 id="weekly-curriculum">Weekly curriculum</h2>
          <OpenLinkedWeek />
          {roadmap.weeks.map((week, index) => (
            <details key={week.id} id={`week-${week.weekNumber}`} open={index === 0}
              className="group scroll-mt-4 rounded-editorial-card border border-border bg-surface">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-editorial-card p-4 [&::-webkit-details-marker]:hidden">
                <span className="mono-label shrink-0 text-muted">W{String(week.weekNumber).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 font-semibold">{week.title}</span>
                <ChevronDown size={19} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
              </summary>
              <div className="grid gap-4 rounded-b-editorial-card bg-sage p-5">
                {week.milestone && <p className="font-semibold">Milestone · {week.milestone}</p>}
                {week.objectives.length > 0 && (
                  <div>
                    <h3>Objectives</h3>
                    <ul className="m-0 list-disc pl-5">
                      {week.objectives.map((objective, objectiveIndex) => <li key={objectiveIndex}>{objective}</li>)}
                    </ul>
                  </div>
                )}
                {week.templates.length > 0 && (
                  <div>
                    <h3>Session topics</h3>
                    <ul className="m-0 grid list-none gap-3 p-0">
                      {week.templates.map((template) => (
                        <li key={template.id}>
                          <p className="font-semibold">{template.title}</p>
                          <p className="text-muted">{template.description}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {week.resources.length > 0 && (
                  <div>
                    <h3>Resources</h3>
                    <ul className="m-0 list-none p-0">
                      {week.resources.map((resource, resourceIndex) => (
                        <li key={resourceIndex}>
                          <a href={resource.url} rel="external noreferrer" className="inline-flex min-h-11 items-center gap-1 underline">
                            {resource.title} <ArrowUpRight size={16} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}
