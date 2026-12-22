import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import workshop from "./assets/studio.webp";
import project from "./assets/prototype.webp";
import { cohortStatus } from "./catalogue";
import { readCohort, readOpenCohorts, readProgrammeRoadmaps, readRoadmaps, readSpringSchedule } from "./data";
import { ProgrammeTime, programmeStart, TrackSchedule } from "./programme-details";
import { publishedNotice } from "./privacy/notice";
import styles from "./home.module.css";

export const metadata: Metadata = {
  description: "App Factory is a student-led engineering programme at USIU-Africa. Explore the Friday Engineering Studios, Wednesday LeetCode and DSA, and the Spring 2027 cohort.",
};

const tracks = [
  { ...springIntake.studio, day: "Fridays", approach: "Worked examples, pair practice, technical reviews and project discovery." },
  { ...springIntake.dsa, day: "Wednesdays", approach: "Guided problems, independent practice and paired mock interviews." },
];

const outcomes = [
  ["150+", "students across community groups and Discord"],
  ["2", "structured cohorts completed"],
  ["3", "projects selected for the accelerator"],
  ["KES 225,000", "in combined prizes for three student teams"],
];

const projects = [
  { team: "Vanguard", name: "CrediLedger", summary: "Digital bookkeeping and credit readiness for Kenya’s informal and micro-business economy." },
  { team: "Overclocked", name: "Career Intelligence Platform", summary: "Helps students turn coursework, projects and professional experiences into career-ready materials." },
  { team: "Alphas", name: "Integrated Public Transport System", summary: "Plans commuter journeys using graph-based routing and verified transport information." },
];

const methodology = [
  "Work through examples and practise with a facilitator.",
  "Implement changes together and review each other’s code.",
  "Solve problems independently before comparing approaches.",
  "Test, debug and explain your engineering decisions.",
  "Share weekly evidence, reflect and act on feedback.",
];

const exposure = [
  ["Nairobi DevFest", "App Factory supported student participation in the developer community event."],
  ["Google recruiter engagement", "Students met recruiters and explored technology career paths."],
  ["Google company visit", "Students visited a professional technology workplace."],
  ["Google Algorithms Workshop", "App Factory leaders practised algorithmic reasoning and interview preparation."],
  ["Salix Data Corporate Challenge", "Three student teams won prizes for their work on automating Statement of Work processes."],
];

export default async function HomePage() {
  const [{ data: intake }, { data: programmes }, { data: published }, { data: open }, { data: slots }] = await Promise.all([
    readCohort(springIntake.slug), readProgrammeRoadmaps(), readRoadmaps(8), readOpenCohorts(), readSpringSchedule(),
  ]);
  const schedule = slots ?? [];
  const linked = programmes?.data ?? [];
  const otherRoadmaps = published?.data.filter((roadmap) => !linked.some(({ slug }) => slug === roadmap.slug)) ?? [];
  const noticeAvailable = Boolean(publishedNotice());
  const candidate = noticeAvailable && open?.data.length === 1 ? open.data[0] : undefined;
  const intakeHref = intake ? `/register/${intake.slug}` : candidate ? `/register/${candidate.slug}` : "/cohorts";

  return (
    <>
      <section className="mx-auto grid max-w-hero items-center gap-9 px-page pt-12 pb-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:py-17 lg:gap-14 lg:py-22">
        <div className="grid min-w-0 justify-items-start gap-5 lg:gap-6">
          <p className="font-semibold text-primary">App Factory at USIU-Africa</p>
          <h1 className={styles.heroTitle}>
            <span className="block">Build competence.</span>{" "}
            <span className="block">Practice engineering.</span>{" "}
            <span className="block">Solve real problems.</span>
          </h1>
          <p className="max-w-[49ch] text-base leading-relaxed text-muted sm:text-lg">
            App Factory is a student-led engineering programme at USIU-Africa. We connect academic coursework to industry engineering through technical practice, collaborative learning and problem-solving.
          </p>
          <div className="ui-actions">
            <ButtonLink href={intakeHref} variant="accent" pill>
              Explore the next cohort <ArrowRight size={17} aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href="/roadmaps" variant="outline" pill>View roadmaps</ButtonLink>
          </div>
        </div>
        <figure className="grid min-w-0 gap-3">
          <div className={`relative aspect-[4/3] overflow-hidden bg-sage md:aspect-[5/4] ${styles.heroPhoto}`}>
            <Image src={workshop} alt="Students reviewing paper interface sketches around a studio table"
              fill sizes="(max-width: 767px) calc(100vw - 3rem), (max-width: 1199px) 44vw, 560px"
              className="object-cover" fetchPriority="high" placeholder="blur" />
          </div>
          <figcaption className="text-sm text-muted">Workshop illustration</figcaption>
        </figure>
      </section>

      <section aria-labelledby="outcomes-title" className="mx-auto grid max-w-hero gap-5 px-page pb-14 lg:pb-22">
        <h2 id="outcomes-title" className="public-heading">App Factory in 2026</h2>
        <dl className="m-0 grid grid-cols-2 border-y border-border lg:grid-cols-4">
          {outcomes.map(([value, label]) => <div key={label} className={styles.outcome}>
            <dt className="text-sm text-muted sm:text-base">{label}</dt>
            <dd className="order-first text-2xl font-semibold tracking-tight sm:text-4xl">{value}</dd>
          </div>)}
        </dl>
      </section>

      <section aria-labelledby="tracks-title" className="border-y border-border bg-sage/55">
        <div className="mx-auto grid max-w-hero gap-7 px-page py-section">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="tracks-title" className="public-heading">Two ways to practise</h2>
            <Link href="/roadmaps" className="inline-flex min-h-11 items-center gap-2 font-semibold">
              Browse all roadmaps <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {tracks.map((track) => {
              const roadmap = linked.find(({ slug }) => slug === track.roadmap);
              const first = programmeStart(schedule, track.track);
              return (
                <article key={track.track} className="flex min-w-0 flex-col items-start gap-4 rounded-editorial-card border border-border bg-surface p-6 sm:p-8">
                  <p className="font-semibold text-primary">
                    {roadmap?.weekCount || track.weeks} weeks · {track.day}{first && <> · <ProgrammeTime slot={first} /></>}
                  </p>
                  <h3 className="text-2xl sm:text-3xl">{track.title}</h3>
                  <p className="max-w-[52ch] text-muted">{track.description}</p>
                  <p className="max-w-[52ch]">{track.approach}</p>
                  {roadmap && <ButtonLink className="mt-auto" variant="outline" pill href={`/roadmaps/${roadmap.slug}`}
                    aria-label={`Explore ${roadmap.title}`}>
                    View roadmap <ArrowRight size={17} aria-hidden="true" />
                  </ButtonLink>}
                </article>
              );
            })}
          </div>
          {otherRoadmaps.length > 0 && (
            <nav aria-label="Other published roadmaps" className="flex flex-wrap gap-x-6 gap-y-1">
              {otherRoadmaps.map((roadmap) => <Link key={roadmap.id} href={`/roadmaps/${roadmap.slug}`}
                className="inline-flex min-h-11 items-center gap-2 font-semibold" aria-label={`Explore ${roadmap.title}`}>
                {roadmap.title} <ArrowRight size={15} className="shrink-0" aria-hidden="true" />
              </Link>)}
            </nav>
          )}
        </div>
      </section>

      <section aria-labelledby="learning-title" className="mx-auto grid max-w-hero items-center gap-7 px-page py-section md:grid-cols-2 lg:gap-16">
        <figure className="grid min-w-0 gap-3">
          <div className="relative aspect-[4/3] overflow-hidden rounded-editorial-card bg-sage">
            <Image src={project} alt="Students discussing a paper prototype together"
              fill sizes="(max-width: 767px) calc(100vw - 3rem), (max-width: 1199px) 44vw, 560px" className="object-cover" />
          </div>
          <figcaption className="text-sm text-muted">Peer review illustration</figcaption>
        </figure>
        <div className="grid gap-4">
          <h2 id="learning-title" className="public-heading">How students learn</h2>
          <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">
            {methodology.map((item) => <li key={item} className="flex items-start gap-3 py-3">
              <ArrowUpRight aria-hidden="true" size={18} className="mt-1 shrink-0 text-primary" /> <span>{item}</span>
            </li>)}
          </ul>
        </div>
      </section>

      <section aria-labelledby="projects-title" className="mx-auto grid max-w-hero gap-6 px-page pb-section">
        <div className="grid gap-2">
          <h2 id="projects-title" className="public-heading">Student projects</h2>
          <p className="max-w-[66ch] text-muted">Three App Factory projects were selected for the Kasi na Maono Accelerator Program in 2026.</p>
        </div>
        <ul className="m-0 grid list-none gap-6 border-y border-border p-0 py-6 md:grid-cols-3">
          {projects.map((item) => <li key={item.team} className="grid content-start gap-2 md:border-s md:border-border md:ps-5 md:first:border-0 md:first:ps-0">
            <p className="font-semibold text-primary">{item.team}</p>
            <h3 className="text-xl">{item.name}</h3>
            <p className="max-w-[40ch] text-muted">{item.summary}</p>
          </li>)}
        </ul>
      </section>

      <section aria-labelledby="exposure-title" className="surface-inverse">
        <div className="mx-auto grid max-w-hero gap-7 px-page py-section lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
          <div className="grid content-start gap-4">
            <h2 id="exposure-title" className="public-heading">Industry exposure in 2026</h2>
            <p className="max-w-[42ch] text-inverse-muted">
              At the university-wide 2026 Innovation Challenge, 179 students took part across more than 60 teams. App Factory helped launch the challenge with the Innovation and Incubation Center.
            </p>
          </div>
          <dl className="m-0 divide-y divide-white/25 border-y border-white/25">
            {exposure.map(([title, description]) => <div key={title} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:gap-4">
              <dt className="font-semibold">{title}</dt>
              <dd className="text-sm text-inverse-muted">{description}</dd>
            </div>)}
          </dl>
        </div>
      </section>

      <section aria-labelledby="intake-title" className="mx-auto max-w-hero px-page py-section">
        <div className="grid items-start gap-6 rounded-editorial-card bg-accent p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-12">
          <div className="grid justify-items-start gap-4">
            <h2 id="intake-title" className="public-heading">{intake ? "January 2027 intake" : "Explore upcoming cohorts"}</h2>
            {intake && <p className="font-semibold">{cohortStatus(intake, noticeAvailable)}</p>}
            <p className="max-w-[47ch]">
              {intake ? "Work through both tracks with your peers, make time for independent practice and share evidence of your progress."
                : "Check the cohort directory for confirmed dates and registration availability."}
            </p>
            <ButtonLink href={intakeHref} pill>
              {intake?.registrationOpen && noticeAvailable ? "Apply for Spring 2027" : intake ? "View cohort and registration" : "See cohorts"}
              <ArrowRight size={17} aria-hidden="true" />
            </ButtonLink>
          </div>
          {intake && <div className="grid gap-3 rounded-editorial-card border border-primary/20 bg-canvas/70 p-5 sm:p-6">
            <h3>Weekly schedule</h3>
            <TrackSchedule schedule={schedule} />
            <p className="text-sm text-muted">Plan around the published timetable and allow for university holidays and schedule changes.</p>
          </div>}
        </div>
      </section>
    </>
  );
}
