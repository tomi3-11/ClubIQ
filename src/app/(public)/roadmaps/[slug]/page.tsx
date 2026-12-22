import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { RoadmapWeeks, type RoadmapWeek } from "@/components/ui/roadmap-weeks";
import { springIntake } from "@/shared/programme";
import { Catalogue, CatalogueState } from "../../catalogue";
import { readProgrammeRoadmaps, readRoadmap, readRoadmaps } from "../../data";
import { OpenLinkedWeek } from "./week-links";

const dateFormat = new Intl.DateTimeFormat("en-KE", { dateStyle: "long", timeZone: "Africa/Nairobi" });

function WeekLinks({ weeks }: { weeks: RoadmapWeek[] }) {
  return (
    <nav aria-label="Roadmap weeks">
      <ul className="m-0 grid list-none gap-2 p-0">
        {weeks.map((week) => (
          <li key={week.id}>
            <a href={`#week-${week.weekNumber}`} className="flex min-h-11 items-center gap-2 text-sm">
              <span className="shrink-0 font-semibold whitespace-nowrap">Week {week.weekNumber}</span>
              <span className="min-w-0 text-muted">{week.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export async function generateMetadata({ params }: PageProps<"/roadmaps/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await readRoadmap(slug);
  return { title: data?.title ?? "Roadmap", description: data?.summary };
}

export default async function RoadmapDetailPage({ params, searchParams }: PageProps<"/roadmaps/[slug]">) {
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

  const programme = slug === springIntake.studio.roadmap || slug === springIntake.dsa.roadmap;
  const { data: published } = await (programme ? readProgrammeRoadmaps() : readRoadmaps(12));
  const choices = published?.data.filter((item) => item.slug !== roadmap.slug) ?? [];
  const { phase } = await searchParams;
  const phases = [...new Set(roadmap.weeks.flatMap((week) => week.phase ? [week.phase] : []))];
  const selected = phases.find((label) => label === phase);
  const weeks = selected ? roadmap.weeks.filter((week) => week.phase === selected) : roadmap.weeks;
  const path = `/roadmaps/${slug}`;

  return (
    <div className="mx-auto grid max-w-public gap-8 px-page py-section">
      <Link href="/roadmaps" className="inline-flex min-h-11 w-fit items-center gap-2 font-semibold">
        <ArrowLeft size={17} aria-hidden="true" /> All roadmaps
      </Link>
      <header className="grid gap-3">
        <p className="text-sm font-semibold text-primary">
          {roadmap.track.name}{roadmap.weeks.length > 0 && ` · ${roadmap.weeks.length} ${roadmap.weeks.length === 1 ? "week" : "weeks"}`}
        </p>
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
      {choices.length > 0 && (
        <nav aria-label="Learning tracks" className="ui-actions">
          <ButtonLink href={`/roadmaps/${roadmap.slug}`} aria-current="page" pill>
            {roadmap.title}
          </ButtonLink>
          {choices.map((item) => (
            <ButtonLink key={item.id} href={`/roadmaps/${item.slug}`} variant="outline" pill>
              {item.title}
            </ButtonLink>
          ))}
        </nav>
      )}
      {roadmap.prerequisites.length > 0 && (
        <section aria-labelledby="prerequisites" className="grid gap-2 rounded-editorial-card bg-sage p-5">
          <h2 id="prerequisites">{programme ? "Programme expectations" : "Prerequisites"}</h2>
          <ul className="m-0 list-disc pl-5">
            {roadmap.prerequisites.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </section>
      )}
      {phases.length > 1 && (
        <nav className="ui-actions" aria-label="Filter roadmap by phase">
          <ButtonLink href={path} variant={selected ? "outline" : "primary"} aria-current={selected ? undefined : "page"} pill>All phases</ButtonLink>
          {phases.map((label) => <ButtonLink key={label} href={`${path}?${new URLSearchParams({ phase: label })}`}
            variant={selected === label ? "primary" : "outline"} aria-current={selected === label ? "page" : undefined} pill>
            {label}
          </ButtonLink>)}
        </nav>
      )}
      <div className="grid items-start gap-6 md:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
        <div className="hidden rounded-editorial-card border border-border bg-surface p-5 md:block">
          <WeekLinks weeks={weeks} />
        </div>
        <details className="rounded-lg border border-border bg-surface px-4 md:hidden">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Jump to a week</summary>
          <WeekLinks weeks={weeks} />
        </details>
        <section className="grid gap-3" aria-labelledby="weekly-curriculum">
          <h2 id="weekly-curriculum">Weekly curriculum</h2>
          <OpenLinkedWeek />
          <RoadmapWeeks weeks={weeks} programme={programme} />
        </section>
      </div>
    </div>
  );
}
