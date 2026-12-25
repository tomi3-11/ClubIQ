import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import { CatalogueState } from "../catalogue";
import type { PublicRoadmap, readRoadmap } from "../data";
import { StudioCallout } from "../studio-callout";
import { WeekNavigation, WeekLink } from "./[slug]/week-links";
import shared from "../learning.module.css";
import styles from "./roadmap.module.css";

type Roadmap = NonNullable<Awaited<ReturnType<typeof readRoadmap>>["data"]>;
type Week = Roadmap["weeks"][number];
const studio = springIntake.studio.roadmap;
const dsa = springIntake.dsa.roadmap;
const dateFormat = new Intl.DateTimeFormat("en-KE", { dateStyle: "long", timeZone: "Africa/Nairobi" });

function trackName(item: { slug: string; title: string }) {
  return item.slug === studio ? "Friday Studio" : item.slug === dsa ? "LeetCode and DSA" : item.title;
}

const studioPhaseLabels = new Map([
  ["Engineering foundations", "Engineering"],
  ["Project discovery and design", "Discovery"],
  ["Project idea review", "Idea review"],
]);

function weekRange(weeks: Week[]) {
  const numbers = weeks.map(week => week.weekNumber);
  return numbers.length > 1 && numbers.at(-1) === numbers[0] + numbers.length - 1
    ? `${numbers[0]}–${numbers.at(-1)}` : numbers.join(", ");
}

export function GuideLinks({ guides, unavailable }: { guides: PublicRoadmap[]; unavailable?: boolean }) {
  return (
    <section id="resources" aria-labelledby="resources-title" className={styles.guides}>
      <h2 id="resources-title">Learning resources</h2>
      {unavailable ? <p role="status">Learning materials are temporarily unavailable.</p>
        : guides.length ? <div>{guides.map(item => (
          <a key={item.id} href={`/roadmaps/${item.slug}`}>{trackName(item)} weekly guide <ArrowUpRight size={18} aria-hidden="true" /></a>
        ))}<a href="/resources">Browse all resources <ArrowUpRight size={18} aria-hidden="true" /></a></div> : <p>No track guides have been published yet.</p>}
    </section>
  );
}

function WeekPlan({ week, programme }: { week: Week; programme: boolean }) {
  const objectives = [...new Set([...week.objectives, ...week.templates.flatMap(template => template.objectives ?? [])])];
  return (
    <div className={styles.plan}>
      {week.templates.map(template => (
        <div key={template.id} className={styles.columns}>
          {programme ? template.description.split(/\r?\n\r?\n/).map((part, index) => {
            const [title, ...body] = part.split("\n");
            return <div key={index}>
              {body.length > 0 && <h3>{title}</h3>}
              {body.length ? body.map((line, lineIndex) => {
                const criterion = /^(.+? \(\d+ points?\)\.) (.+)$/.exec(line);
                return criterion ? <p key={lineIndex} className={styles.criterion}>
                  <strong>{criterion[1]}</strong>{" "}{criterion[2]}
                </p> : <p key={lineIndex}>{line}</p>;
              }) : <p>{title}</p>}
            </div>;
          }) : <div><h3>{template.title}</h3><p>{template.description}</p></div>}
        </div>
      ))}
      {objectives.length > 0 && <div className={styles.objectives}>
        <h3>Learning goals</h3>
        <ul>{objectives.map(item => <li key={item}>{item}</li>)}</ul>
      </div>}
      <div className={styles.links}>
        {week.resources.map(({ title, url }, index) => {
          const link = URL.parse(url);
          return link?.protocol === "https:" && !link.username && !link.password
            ? <a key={index} href={link.href} rel="external noreferrer">{title || link.href} <ArrowUpRight aria-hidden="true" size={16} /></a>
            : <span key={index}>{title || "Untitled resource"}</span>;
        })}
        <WeekLink number={week.weekNumber} />
      </div>
    </div>
  );
}

export function Curriculum({ roadmap, choices, phase, path }: {
  roadmap: Roadmap; choices: PublicRoadmap[]; phase?: string | string[]; path: string;
}) {
  const friday = roadmap.slug === studio;
  const wednesday = roadmap.slug === dsa;
  const programme = friday || wednesday;
  const tracks = [roadmap, ...choices.filter(item => item.slug !== roadmap.slug)]
    .sort((a, b) => Number(b.slug === studio) - Number(a.slug === studio));
  const phases = [...new Set(roadmap.weeks.flatMap(week => week.phase ? [week.phase] : []))];
  const selected = phases.length > 1 ? phases.find(item => item === phase) : undefined;
  const weeks = selected ? roadmap.weeks.filter(week => week.phase === selected) : roadmap.weeks;
  const milestones = roadmap.weeks.filter(week => week.milestone);
  const count = roadmap.weeks.length;
  const revision = roadmap.currentRevision;
  return (
    <>
      <section aria-labelledby="roadmap-title" className={styles.curriculum}>
        <header className={shared.hero}>
          <div className={styles.heading}>
            {path === "/roadmaps" ? <p className={shared.label}>Roadmaps</p>
              : <Link className={shared.label} href="/roadmaps">All roadmaps</Link>}
            {tracks.length > 1 && <nav aria-label="Learning tracks" className={styles.switcher}>
              {tracks.map(item => <a key={item.slug} href={`/roadmaps/${item.slug}`}
                aria-current={roadmap.slug === item.slug ? "page" : undefined}>{trackName(item)}</a>)}
            </nav>}
          </div>
          <h1 id="roadmap-title">{wednesday ? "LeetCode & DSA" : trackName(roadmap)}{programme && count > 0 && <>.<br /> {count} {count === 1 ? "week" : "weeks"} of practice.</>}</h1>
          <p className={shared.lead}>{roadmap.summary}</p>
        </header>

        {weeks.length > 0 ? <>
          <div id="curriculum" className={styles.tools}>
            <h2 className={phases.length > 1 ? "sr-only" : styles.weekly}>Weekly curriculum</h2>
            {phases.length > 1 && <nav aria-label="Filter roadmap by phase" className={styles.filters}>
              <a href={`${path}#curriculum`} aria-current={!selected ? "page" : undefined}>All {count} weeks</a>
              {phases.map(label => (
                <a key={label} href={`${path}?${new URLSearchParams({ phase: label })}#curriculum`}
                  aria-current={selected === label ? "page" : undefined}>
                  {friday ? studioPhaseLabels.get(label) ?? label : label} · {weekRange(roadmap.weeks.filter(item => item.phase === label))}
                </a>
              ))}
            </nav>}
            <WeekNavigation key={selected ?? "all"} weeks={weeks.map(({ weekNumber, title }) => ({ weekNumber, title }))} />
          </div>
          <div className={styles.rows}>
            {weeks.map((week, index) => (
              <details key={week.id} id={`week-${week.weekNumber}`} open={index === 0} className={styles.week}>
                <summary>
                  <span className={styles.number}><span aria-hidden="true">W{String(week.weekNumber).padStart(2, "0")}</span>
                    <span className="sr-only">Week {week.weekNumber}</span>
                  </span>
                  <span>
                    {(week.phase || week.milestone) && <small>{week.milestone || week.phase}</small>}
                    {week.title}
                  </span>
                  <Plus aria-hidden="true" size={22} />
                </summary>
                <WeekPlan week={week} programme={programme} />
              </details>
            ))}
          </div>
        </> : <CatalogueState title="No published weeks">Weekly content will appear here once published.</CatalogueState>}
        <div className={styles.meta}>
          {revision.publishedAt && <span>Revision {revision.revisionNumber} · Published <time dateTime={revision.publishedAt}>{dateFormat.format(new Date(revision.publishedAt))}</time></span>}
          {programme && <a href={`/programs#${friday ? "assessment" : "dsa-assessment"}`}>How assessment works <ArrowUpRight aria-hidden="true" size={16} /></a>}
        </div>
        {roadmap.prerequisites.length > 0 && <div className={shared.notice}>
          <div><h2 className={styles.weekly}>{programme ? "What to plan for" : "Prerequisites"}</h2>
            <ul className={styles.requirements}>{roadmap.prerequisites.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </div>
        </div>}
      </section>

      {milestones.length > 0 && <section aria-labelledby="reviews">
        <p className={shared.label}>Milestones</p>
        <h2 id="reviews">{wednesday ? "Check your interview readiness." : "Show what you’ve learned."}</h2>
        <div className={styles.reviews}>
          {milestones.map(week => <article className={shared.panel} key={week.id}>
            <h3>{week.milestone}</h3>
            <p>{week.objectives.join(" ")}</p>
            <a href={`${selected ? path : ""}#week-${week.weekNumber}`}>Review week {week.weekNumber} <ArrowUpRight size={16} aria-hidden="true" /></a>
          </article>)}
        </div>
      </section>}
      {path === "/roadmaps" && <GuideLinks guides={choices} />}
      {friday && <StudioCallout />}
      {wednesday && <section className={shared.callout} aria-labelledby="wednesday">
        <div>
          <p className={shared.label}>Wednesday sessions</p>
          <h2 id="wednesday">Practise with a partner.</h2>
          <p>No registration required.</p>
        </div>
        <ButtonLink pill href="/sessions?track=dsa">See the weekly schedule</ButtonLink>
      </section>}
    </>
  );
}
