import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { springIntake } from "@/shared/programme";
import { readProgrammeRoadmaps, readSpringSchedule } from "../data";
import { programmeStart, ProgrammeTime } from "../programme-details";
import { StudioCallout } from "../studio-callout";
import styles from "../learning.module.css";
import program from "./programs.module.css";

export const metadata: Metadata = {
  title: "Programs",
  description: "Compare Friday Studio and Wednesday LeetCode and DSA at USIU-Africa. See how the sessions work, what to practise and how each track is assessed.",
};

const tracks = [
  {
    ...springIntake.studio, name: "Friday Studio", day: "Friday",
    description: "Build a feature with your team and review a teammate’s code. Plan another 4–6 hours each week to test, document and improve your work.",
    submission: "By Friday at 6 pm EAT, link your team’s work and add a 100–150 word reflection on your own contribution.",
  },
  {
    ...springIntake.dsa, name: "LeetCode and DSA", day: "Wednesday",
    description: "Compare algorithms, choose a data structure and explain the trade-offs in a mock interview. Allow 2–3 hours a week for independent practice.",
    submission: "Submit the two core problems by Tuesday at 8 pm EAT. Try the optional challenge when you’re ready.",
  },
];

const steps = [
  ["Recall", "Explain a concept from the last session in your own words."],
  ["Watch", "Follow a worked example and question the choices behind it."],
  ["Practise", "Try a change in pairs, then apply it with your team."],
  ["Review", "Test each other’s work and give specific feedback."],
  ["Reflect", "Record your contribution and choose what to practise next."],
];

const studioMarks = [
  [48, "Weekly work", "Four points each week for the team’s work, its quality, your reasoning and reflection."],
  [20, "Week 8 review", "Demonstrate a working feature from the interface to the database and explain how to release it safely."],
  [20, "Week 12 review", "Defend your choice of problem, compare three ideas and propose a feasible next test."],
  [12, "Individual checks", "Apply what you learned to an unfamiliar task in weeks 4, 8 and 12."],
];

const dsaMarks = [
  ["Take-home assignments", 35], ["Live participation", 15], ["Peer review", 10],
  ["Week 5 checkpoint", 15], ["Final mock interview", 25],
];

const dayFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Nairobi" });

export default async function ProgramsPage() {
  const [published, schedule] = await Promise.all([readProgrammeRoadmaps(), readSpringSchedule()]);
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.label}>Programs · App Factory</p>
        <h1>Learn by building.<br /> Show how it works.</h1>
        <p className={styles.lead}>Practise solving problems on Wednesdays. Build software with a team on Fridays. In both tracks, you’ll test your ideas and explain the decisions behind your code.</p>
        <div className={styles.notice}>
          <p>Only Friday Studio requires registration. You can attend Wednesday LeetCode and DSA sessions without signing up.</p>
          <a href="#tracks">Compare tracks <ArrowUpRight aria-hidden="true" size={16} /></a>
        </div>
      </header>

      <dl className={program.facts}>
        <div><dt>weeks of Friday Studio</dt><dd>{springIntake.studio.weeks}</dd></div>
        <div><dt>Wednesday DSA sessions</dt><dd>{springIntake.dsa.weeks}</dd></div>
        <div><dt>learning tracks</dt><dd>02</dd></div>
      </dl>

      <section className={styles.pair} aria-labelledby="practice">
        <div className={styles.prose}>
          <p className={styles.label}>Inside Friday Studio</p>
          <h2 id="practice">One shared app.<br /> Eight weeks of practice.</h2>
          <p>Start with a Git branch and a code review. Add automated tests, design an API, connect a database and build an accessible interface. By week eight, your team will deploy a working feature.</p>
          <p>Spend the last four weeks investigating a problem people face. Present the evidence, your proposed solution and a plan to test it. A prototype is optional.</p>
        </div>
        <div className={styles.panel}>
          <h3>What to bring each week</h3>
          <ul>
            <li>A change you can demonstrate and explain.</li>
            <li>A test case that challenged your assumptions.</li>
            <li>Feedback on a teammate’s work.</li>
            <li>A short reflection on what you’ll try next.</li>
          </ul>
          <p>Keep your team’s work in one evidence index so a reviewer can trace each decision to a change, a test or a conversation.</p>
        </div>
      </section>

      <section aria-labelledby="tracks">
        <p className={styles.label}>Spring 2027 · USIU-Africa</p>
        <h2 id="tracks">Your week at App Factory.</h2>
        <div className={`${styles.pair} ${program.tracks}`}>
          {tracks.map((track, index) => {
            const slot = programmeStart(schedule.data ?? [], track.track);
            const first = slot?.startsAt ?? new Date(track.startsOn);
            const guide = published.data?.data.find(item => item.slug === track.roadmap);
            return (
              <article key={track.track} className={index === 0 ? "surface-inverse" : undefined}>
                <p className={styles.label}>{track.day}s · {track.weeks} weeks</p>
                <h3>{track.name}</h3>
                <p className={program.schedule}>
                  Starts <time dateTime={first.toISOString()}>{dayFormat.format(first)}</time>
                  {slot && <span><ProgrammeTime slot={slot} /></span>}
                </p>
                <p>{track.description}</p>
                <p>{track.submission}</p>
                {guide ? <ButtonLink pill variant="outline" href={`/roadmaps/${guide.slug}`}>{track.day} roadmap</ButtonLink>
                  : <p>{published.unavailable ? "Roadmap temporarily unavailable." : "Roadmap not published yet."}</p>}
              </article>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="method">
        <p className={styles.label}>How we learn</p>
        <h2 id="method">From a worked example<br /> to your own solution.</h2>
        <ol className={program.steps}>
          {steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <section aria-labelledby="assessment">
        <p className={styles.label}>Assessment · Friday Studio</p>
        <div className={program.introduction}>
          <h2 id="assessment">How the 100 points<br /> add up.</h2>
          <p>Friday Studio and DSA are scored separately. The proposed target for each Studio review is 14 out of 20, with all mandatory conditions met.</p>
        </div>
        <div className={program.marks}>
          {studioMarks.map(([score, title, text]) => (
            <article key={title}>
              <strong>{score}<span className="sr-only"> points</span></strong>
              <h3>{title}</h3><p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.pair} aria-labelledby="dsa-assessment">
        <div className={styles.prose}>
          <p className={styles.label}>Assessment · Wednesday DSA</p>
          <h2 id="dsa-assessment">Can you explain your solution?</h2>
          <p>Talk through a correct first approach before you optimise. Show where your solution might fail, test the edge cases and explain how much time and memory it uses.</p>
          <p>The week five checkpoint and final mock interview put those skills into practice.</p>
        </div>
        <dl className={program.weights}>
          {dsaMarks.map(([component, weight]) => <div key={component}><dt>{component}</dt><dd>{weight}%</dd></div>)}
        </dl>
      </section>
      <StudioCallout />
    </div>
  );
}
