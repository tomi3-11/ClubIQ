import { ArrowRight, CalendarDays, GitBranch } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import type { PublicCohort, PublicRoadmap } from "./data";

const formatDate = new Intl.DateTimeFormat("en-KE", {
  timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric",
});
const formatDeadline = new Intl.DateTimeFormat("en-KE", {
  timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short",
});

export function Catalogue({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-public gap-8 px-page py-section">
      <header className="grid gap-3">
        <h1 className="display-title">{title}</h1>
        <p className="max-w-[55ch] text-muted">{description}</p>
      </header>
      {children}
    </div>
  );
}

export function CatalogueState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2 rounded-editorial-card border border-border bg-sage p-6">
      <h2>{title}</h2>
      <p className="max-w-[60ch] text-muted">{children}</p>
    </section>
  );
}

export function RoadmapCards({ roadmaps }: { roadmaps: PublicRoadmap[] }) {
  return (
    <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2">
      {roadmaps.map((roadmap) => (
        <li key={roadmap.id} className="flex min-w-0 flex-col items-start gap-4 rounded-editorial-card border border-border bg-surface p-6">
          <p className="flex items-center gap-2 text-sm font-semibold text-primary">
            <GitBranch size={18} aria-hidden="true" /> {roadmap.track.name}
          </p>
          <div className="grid gap-2">
            <h3>{roadmap.title}</h3>
            <p className="text-muted">{roadmap.summary}</p>
          </div>
          <p className="mt-auto text-sm text-muted">
            {roadmap.weekCount} {roadmap.weekCount === 1 ? "week" : "weeks"}
            {roadmap.milestoneCount > 0 && ` · ${roadmap.milestoneCount} ${roadmap.milestoneCount === 1 ? "milestone" : "milestones"}`}
          </p>
          <Link href={`/roadmaps/${roadmap.slug}`} className="inline-flex min-h-11 items-center gap-2 font-semibold"
            aria-label={`Explore ${roadmap.title}`}>
            Explore roadmap <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function cohortStatus(cohort: PublicCohort, noticeAvailable: boolean) {
  return cohort.registrationOpen ? (noticeAvailable ? "Applications open" : "Applications paused")
    : cohort.lifecycle === "COMPLETED" ? "Completed"
      : cohort.lifecycle === "UPCOMING" && !cohort.registrationOpensAt ? "Registration dates to be announced"
      : cohort.lifecycle === "UPCOMING" ? "Upcoming · registration closed" : "Active · registration closed";
}

export function CohortDates({ cohort }: { cohort: PublicCohort }) {
  return (
    <dl className="grid gap-3 border-t border-border pt-4 text-sm">
      <div>
        <dt className="font-semibold">Programme dates</dt>
        <dd className="text-muted">
          <time dateTime={cohort.startsAt}>{formatDate.format(new Date(cohort.startsAt))}</time>
          {" – "}
          <time dateTime={cohort.endsAt}>{formatDate.format(new Date(cohort.endsAt))}</time>
        </dd>
      </div>
      {cohort.lifecycle !== "COMPLETED" && cohort.registrationOpensAt && cohort.registrationClosesAt && (
        <div>
          <dt className="font-semibold">Registration window (EAT)</dt>
          <dd className="text-muted">
            <time dateTime={cohort.registrationOpensAt}>{formatDeadline.format(new Date(cohort.registrationOpensAt))}</time>
            {" – "}
            <time dateTime={cohort.registrationClosesAt}>{formatDeadline.format(new Date(cohort.registrationClosesAt))}</time>
          </dd>
        </div>
      )}
    </dl>
  );
}

export function CohortCard({ cohort, featured = false, noticeAvailable }: {
  cohort: PublicCohort; featured?: boolean; noticeAvailable: boolean;
}) {
  const canApply = cohort.registrationOpen && noticeAvailable;
  return (
    <article className={`grid content-start justify-items-start gap-3 rounded-editorial-card border border-border p-6 ${featured ? "bg-sage" : "bg-surface"}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-primary">
        <CalendarDays size={18} aria-hidden="true" /> {cohortStatus(cohort, noticeAvailable)}
      </p>
      <h3>{cohort.name}</h3>
      <p className="text-muted">{cohort.description}</p>
      <CohortDates cohort={cohort} />
      <ButtonLink href={`/register/${cohort.slug}`} variant={canApply ? "primary" : "outline"}
        aria-label={`${canApply ? "Apply to" : "View details for"} ${cohort.name}`}>
        {canApply ? "Apply" : "View cohort"} <ArrowRight size={17} aria-hidden="true" />
      </ButtonLink>
    </article>
  );
}

export function CatalogueNavigation({ href, cursor, query = {}, nextCursor, related }: {
  href: string;
  cursor?: string | string[];
  query?: Record<string, string>;
  nextCursor?: string | null;
  related: { href: string; label: string };
}) {
  function pageUrl(page?: string) {
    const search = new URLSearchParams(query);
    if (page) search.set("cursor", page);
    return search.size ? `${href}?${search}` : href;
  }

  return (
    <nav className="ui-actions" aria-label="Catalogue navigation">
      {typeof cursor === "string" && <ButtonLink href={pageUrl()} variant="ghost">First page</ButtonLink>}
      {nextCursor && <ButtonLink href={pageUrl(nextCursor)} variant="outline">Next page</ButtonLink>}
      <ButtonLink href={related.href} variant="outline">{related.label} <ArrowRight size={17} aria-hidden="true" /></ButtonLink>
    </nav>
  );
}
