import { ArrowDown, ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import { CatalogueState } from "../catalogue";
import { readRoadmap, readSpringSchedule, type ProgrammeSlot } from "../data";
import { ProgrammeDate, ProgrammeTime } from "../programme-details";
import { ReadingDialog } from "../reading-dialog";
import { StudioCallout } from "../studio-callout";
import shared from "../learning.module.css";
import styles from "./sessions.module.css";

export const metadata: Metadata = {
  title: "Sessions",
  description: "Find upcoming App Factory sessions and explore the Spring 2027 timetable for Friday Studio and Wednesday LeetCode and DSA.",
};

const month = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", month: "long", year: "numeric" });
const date = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", weekday: "short", day: "numeric", month: "short" });
const filters = { all: "All", studio: "Friday Studio", dsa: "LeetCode and DSA" };
type Roadmap = NonNullable<Awaited<ReturnType<typeof readRoadmap>>["data"]>;

function session(slot: ProgrammeSlot, roadmap?: Roadmap) {
  const track: "dsa" | "studio" = slot.track === springIntake.dsa.track ? "dsa" : "studio";
  // A cohort can still be teaching an earlier revision. Only describe a matching public week.
  const week = roadmap?.weeks.find(item => item.id === slot.weekId);
  return {
    slot, track,
    title: week?.title ?? `${filters[track]} · Week ${slot.week}`,
    goals: week?.objectives ?? [],
    href: week && roadmap ? `/roadmaps/${roadmap.slug}#week-${week.weekNumber}` : undefined,
  };
}

type Session = ReturnType<typeof session>;

function Details({ item, row }: { item: Session; row?: ReactNode }) {
  const { slot, title, track, goals, href } = item;
  return (
    <ReadingDialog trigger={row ?? "Session details"} triggerClass={row ? styles.row : undefined}
      label={`${filters[track]} · Week ${slot.week}`} title={title}
      description={track === "dsa" ? "Wednesday practice is open. No registration required." : "This session is for the Friday Studio cohort."}>
      <dl>
        <dt>{slot.status === "CANCELLED" ? "Cancelled" : slot.status === "COMPLETED" ? "Completed" : "When"}</dt>
        <dd><ProgrammeDate value={slot.startsAt} /> · <span className="whitespace-nowrap"><ProgrammeTime slot={slot} /></span></dd>
        {goals.length > 0 && <>
          <dt>Learning goals</dt>
          {goals.map(goal => <dd key={goal}>{goal}</dd>)}
        </>}
      </dl>
      {href && <a href={href}>Explore week {slot.week} on the roadmap <ArrowRight size={18} aria-hidden="true" /></a>}
    </ReadingDialog>
  );
}

function Upcoming({ item }: { item: Session }) {
  const { track, slot, title, goals } = item;
  return (
    <article className={styles.card}>
      <div><span>{filters[track]}</span> Week {slot.week}</div>
      <h2>{title.replace("Big O", "Big O")}</h2>
      <p>{goals.slice(0, 2).join(" ") || springIntake[track].description}</p>
      <p className={styles.when}>
        <time dateTime={slot.startsAt.toISOString()}>{date.format(slot.startsAt)}</time> · <ProgrammeTime slot={slot} />
      </p>
      <Details item={item} />
    </article>
  );
}

function Timetable({ sessions, currentMonth }: { sessions: Session[]; currentMonth: string }) {
  const months = Map.groupBy(sessions, item => month.format(item.slot.startsAt));
  return (
    <section aria-labelledby="schedule" className={styles.timetable}>
      <p className={shared.label}>{springIntake.name} · East Africa Time</p>
      <h2 id="schedule" tabIndex={-1}>Semester schedule</h2>
      {[...months].map(([name, items]) => (
        <details key={name} open={name === currentMonth}>
          <summary>
            {name} <span>{items.length} {items.length === 1 ? "session" : "sessions"}</span>
            <ChevronDown aria-hidden="true" size={22} />
          </summary>
          {items.map((item, index) => {
            const { slot, track, title } = item;
            return <Details key={index} item={item} row={<>
              <time dateTime={slot.startsAt.toISOString()}>{date.format(slot.startsAt)}</time>
              <span>{filters[track]} · Week {slot.week}</span>
              <strong>{title}</strong>
              <span>{slot.status === "CANCELLED" ? "Cancelled" : <ProgrammeTime slot={slot} />}</span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </>} />;
          })}
        </details>
      ))}
    </section>
  );
}

export default async function SessionsPage({ searchParams }: PageProps<"/sessions">) {
  const [{ track }, schedule, studio, dsa] = await Promise.all([
    searchParams, readSpringSchedule(), readRoadmap(springIntake.studio.roadmap), readRoadmap(springIntake.dsa.roadmap),
  ]);
  const active = track === "studio" || track === "dsa" ? track : "all";
  const sessions = (schedule.data ?? [])
    .map(slot => session(slot, slot.track === springIntake.dsa.track ? dsa.data : studio.data))
    .filter(item => active === "all" || item.track === active);
  const now = new Date();
  const upcoming = sessions.filter(({ slot }) => slot.status === "PLANNED" && slot.endsAt > now).slice(0, 4);

  return (
    <div className={shared.page}>
      <section aria-label="Upcoming sessions">
        <header className={`${shared.hero} ${styles.hero}`}>
          <p className={shared.label}>Sessions · {springIntake.name}</p>
          <h1>Come with a question.<br />Leave with a next&nbsp;step.</h1>
          <p className={shared.lead}>Practise algorithms on Wednesdays and build with your team on Fridays. Only Friday Studio requires cohort registration.</p>
        </header>
        <div className={styles.tools}>
          <nav aria-label="Filter sessions">
            {Object.entries(filters).map(([key, label]) => (
              <Link key={key} href={key === "all" ? "/sessions" : `/sessions?track=${key}`}
                scroll={false} aria-current={active === key ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          {sessions.length > 0 && <a href="#schedule">Semester schedule <ArrowDown size={16} aria-hidden="true" /></a>}
        </div>
        {schedule.unavailable ? <CatalogueState title="Schedule unavailable">Please try again in a moment.</CatalogueState>
          : !sessions.length ? <CatalogueState title="No published dates">Session dates will appear here once published.</CatalogueState>
          : upcoming.length ? <div className={styles.grid}>{upcoming.map((item, index) => <Upcoming key={index} item={item} />)}</div>
          : <p>No upcoming sessions. You can still explore the semester schedule below.</p>}
      </section>
      {sessions.length > 0 && <Timetable key={active} sessions={sessions}
        currentMonth={month.format((upcoming[0] ?? sessions[0]).slot.startsAt)} />}
      <section className={shared.panel}>
        <p className={shared.label}>Before the session</p>
        <h2>Bring one problem to work through.</h2>
        <p>Trace an algorithm on paper or try to reproduce a bug in your practice app. Where did you get stuck? Bring that example to the group.</p>
        <ButtonLink className="mt-5" href="/resources" variant="outline" pill>Explore resources</ButtonLink>
      </section>
      {active !== "dsa" && <StudioCallout />}
    </div>
  );
}
