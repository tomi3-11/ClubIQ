import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import workshop from "./assets/studio.webp";
import project from "./assets/prototype.webp";
import { cohortStatus } from "./catalogue";
import { readCohort, readProgrammeRoadmaps, readSpringSchedule } from "./data";
import { ProgrammeTime, programmeStart } from "./programme-details";
import { publishedNotice } from "./privacy/notice";
import { studentProjects } from "./student-projects";
import styles from "./home.module.css";

export const metadata: Metadata = {
  description: "App Factory is a student-led engineering programme at USIU-Africa. Practise algorithms on Wednesdays and build software together in Friday Studio.",
};

const tracks = [
  {
    ...springIntake.studio, name: "Friday Studio", day: "Fridays",
    description: "Spend eight weeks building and testing a shared application. Then interview people, compare ideas and pitch a project grounded in what you learned.",
    action: "Friday roadmap",
  },
  {
    ...springIntake.dsa, name: "LeetCode and DSA", day: "Wednesdays",
    description: "Work through a problem with a partner, test your solution and explain its time and space costs. Practise in mock interviews as you go.",
    action: "Wednesday roadmap",
  },
];

const outcomes = [
  ["150+", "students across community groups and Discord"],
  ["02", "structured cohorts completed"],
  ["03", "projects selected for the accelerator"],
];

const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "long", year: "numeric" });

export default async function HomePage() {
  const [cohort, programmes, slots] = await Promise.all([
    readCohort(springIntake.slug), readProgrammeRoadmaps(), readSpringSchedule(),
  ]);
  const intake = cohort.data;
  const notice = Boolean(publishedNotice());
  const open = intake?.registrationOpen && notice;
  const details = intake && `/register/${intake.slug}`;
  const starts = tracks.map(track => programmeStart(slots.data ?? [], track.track));
  const studioStart = starts[0]?.startsAt ?? new Date(springIntake.studio.startsOn);

  return (
    <div className={styles.home}>
      <section className={styles.hero} aria-labelledby="intro-title">
        <div>
          <p className={`${styles.label} ${styles.kicker}`}>Student-led engineering · USIU-Africa</p>
          <h1 id="intro-title">Build software<br /> that solves<br /> <em>real</em> problems.</h1>
          <p className={styles.intro}>
            At App Factory, students practise algorithms on Wednesdays and build software together on Fridays. Bring your questions and learn alongside other developers.
          </p>
          <div className={`ui-actions ${styles.heroActions}`}>
            <ButtonLink href="#intake-title" variant="accent" pill>Friday cohort</ButtonLink>
            <ButtonLink href="/roadmaps" variant="outline" pill>View roadmaps</ButtonLink>
          </div>
        </div>
        <figure className={styles.art}>
          <div className={styles.arch}>
            <Image src={workshop} alt="Students reviewing paper interface sketches around a studio table"
              fill sizes="(max-width: 767px) 90vw, (max-width: 1439px) 42vw, 610px" fetchPriority="high" placeholder="blur" />
          </div>
          <svg className={styles.star} viewBox="0 0 100 100" aria-hidden="true">
            {[0, 45, 90, 135].map(angle => <path key={angle} transform={`rotate(${angle} 50 50)`}
              d="M50 1v98" stroke="currentColor" strokeWidth="6" />)}
          </svg>
          <div className={styles.note}>
            <span className={styles.label}>January cohort</span>
            <strong>Friday Studio</strong>
            <time dateTime={studioStart.toISOString()}>{date.format(studioStart)}</time>
          </div>
          <figcaption>Workshop illustration</figcaption>
        </figure>
      </section>

      <section aria-labelledby="outcomes-title" className={styles.outcomes}>
        <h2 className={styles.label} id="outcomes-title">App Factory in 2026</h2>
        <dl>
          {outcomes.map(([value, label]) => <div key={label}>
            <dt>{label}</dt><dd>{value}</dd>
          </div>)}
        </dl>
      </section>

      <div className={styles.content}>
        <section className={styles.split} aria-labelledby="learning-title">
          <div>
            <p className={styles.label}>How we learn</p>
            <h2 id="learning-title">What happens after your code works?</h2>
          </div>
          <div>
            <p>Show a teammate how it works. Ask them to find an edge case you missed. At App Factory, you practise giving feedback, testing assumptions and explaining the choices behind your code.</p>
            <a className={styles.textLink} href="#tracks-title">Explore the two tracks <ArrowUpRight aria-hidden="true" size={17} /></a>
          </div>
        </section>

        <section aria-labelledby="tracks-title">
          <p className={styles.label}>The weekly programme</p>
          <h2 id="tracks-title">Two ways to practise.</h2>
          <div className={styles.tracks} id="weekly-sessions">
            {tracks.map((track, index) => {
              const roadmap = programmes.data?.data.find(item => item.slug === track.roadmap);
              const start = starts[index];
              const first = start?.startsAt ?? new Date(track.startsOn);
              return (
                <article key={track.track} className={index === 0 ? "surface-inverse" : undefined}>
                  <p className={styles.label}>{track.day} · {track.weeks} weeks</p>
                  <h3>{track.name}</h3>
                  <p className={styles.date}>
                    Starts <time dateTime={first.toISOString()}>{date.format(first)}</time>
                    {start && <>{" "}<span className={styles.hours}>· <ProgrammeTime slot={start} /></span></>}
                  </p>
                  <p>{track.description}</p>
                  <p className={styles.entry}>{index === 0 ? "Cohort registration required." : "No registration required."}</p>
                  <ButtonLink variant="outline" pill href={roadmap ? `/roadmaps/${roadmap.slug}` : "/roadmaps"}>
                    {roadmap ? track.action : "Browse roadmaps"}
                  </ButtonLink>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="projects-title">
          <p className={styles.label}>Student projects · 2026</p>
          <h2 id="projects-title">Three ideas selected for the Kasi na Maono accelerator.</h2>
          <div className={styles.projects}>
            {studentProjects.map(({ name, summary }) => <article key={name}>
              <h3>{name}</h3>
              <p>{summary}</p>
            </article>)}
          </div>
        </section>

        <section aria-labelledby="exposure-title" className={styles.story}>
          <figure>
            <Image src={project} alt="Students discussing a paper prototype together" fill
              sizes="(max-width: 767px) 90vw, (max-width: 1280px) 44vw, 570px" />
            <figcaption>Peer review illustration</figcaption>
          </figure>
          <div>
            <p className={styles.label}>Industry experience · 2026</p>
            <h2 id="exposure-title">A challenge from Salix Data.</h2>
            <p>Three student teams built tools to automate how companies prepare statements of work. Together they won KES 225,000 at the Salix Data Corporate Challenge.</p>
            <a className={styles.textLink} href="/community#industry">More industry experiences <ArrowUpRight aria-hidden="true" size={17} /></a>
          </div>
        </section>

        <section className={styles.intake} aria-labelledby="intake-title">
          <div>
            <p className={styles.label}>Spring 2027 · USIU-Africa</p>
            <h2 id="intake-title">Friday Studio starts<br /> <time dateTime={studioStart.toISOString()}>{date.format(studioStart)}</time>.</h2>
            <p>{intake ? cohortStatus(intake, notice) : cohort.unavailable
              ? "Registration status is temporarily unavailable." : "Registration dates to be announced"}</p>
          </div>
          {details ? <ButtonLink href={details} pill>{open ? "Join Friday Studio" : "View cohort details"}</ButtonLink>
            : <ButtonLink href="#tracks-title" pill>See the programme</ButtonLink>}
        </section>
      </div>
    </div>
  );
}
