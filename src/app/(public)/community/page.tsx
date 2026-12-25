import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import workshop from "../assets/studio.webp";
import { studentProjects } from "../student-projects";
import { StudioCallout } from "../studio-callout";
import shared from "../learning.module.css";
import styles from "./community.module.css";

export const metadata: Metadata = {
  title: "Community",
  description: "Meet the student projects selected for Kasi na Maono and explore App Factory’s 2026 challenges, workshops and industry visits.",
};

const milestones = [
  {
    date: "March 2026",
    title: "The USIU-Africa Innovation Challenge",
    detail: "App Factory and the Innovation and Incubation Center helped launch a university-wide hackathon. From 12 to 14 March, 179 students competed in more than 60 teams.",
  },
  {
    date: "2026",
    title: "Two cohorts completed the programme",
    detail: "The first cohort built five working projects. Across App Factory groups and Discord, more than 150 students formed a community around programming and problem-solving.",
  },
  {
    date: "2026",
    title: "Three teams won at the Salix Data Corporate Challenge",
    detail: "The teams built tools to automate how companies prepare statements of work. Together they won KES 225,000 in prizes.",
  },
];

const posters = {
  Vanguard: ["Small", "business"],
  Overclocked: ["Career", "tools"],
  Alphas: ["City", "routes"],
};

export default function CommunityPage() {
  return (
    <div className={shared.page}>
      <section aria-labelledby="community">
        <header className={shared.hero}>
          <p className={shared.label}>The community</p>
          <h1 id="community">The work matters.<br />So do the people.</h1>
          <p className={shared.lead}>At USIU-Africa, students learn from each other in code reviews, at the whiteboard and on teams tackling their first industry challenge.</p>
        </header>
        <div className={`${shared.pair} ${styles.intro}`}>
          <figure>
            <Image src={workshop} alt="Students comparing sketches for a mobile app around a workshop table"
              fill sizes="(max-width: 767px) 90vw, (max-width: 1315px) 44vw, 580px" placeholder="blur" fetchPriority="high" />
            <figcaption>Workshop illustration</figcaption>
          </figure>
          <div className={shared.prose}>
            <p className={shared.label}>Peer learning</p>
            <h2>Show your thinking.<br /> Ask a better question.</h2>
            <p>What happens if the list is empty? Could someone else run your code? A teammate’s question can turn a working solution into one you can test, explain and improve.</p>
            <a className={styles.link} href="/programs#method">How we learn <ArrowUpRight size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      <section aria-labelledby="highlights">
        <header className={styles.heading}>
          <div>
            <p className={shared.label}>Accomplishments</p>
            <h2 id="highlights">A year of building together.</h2>
          </div>
          <p>Highlights from 2026, across the programme and the wider university.</p>
        </header>
        {milestones.map(({ date, title, detail }) => (
          <article key={title} className={styles.milestone}>
            <span>{date}</span>
            <div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
          </article>
        ))}
      </section>

      <section aria-labelledby="projects">
        <header className={styles.heading}>
          <div>
            <p className={shared.label}>Student projects · 2026</p>
            <h2 id="projects">Three ideas for everyday problems.</h2>
          </div>
          <p>The Innovation and Incubation Center selected these projects for the Kasi na Maono accelerator.</p>
        </header>
        <div className={styles.gallery}>
          {studentProjects.map(({ team, name, summary }) => (
            <article key={team}>
              <div className={styles.poster} aria-hidden="true">{posters[team][0]}<br />{posters[team][1]}</div>
              <p className={shared.label}>Team {team}</p>
              <h3>{name}</h3>
              <p>{summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="industry">
        <header className={styles.heading}>
          <div>
            <p className={shared.label}>Industry experiences · 2026</p>
            <h2 id="industry">Beyond the studio.</h2>
          </div>
        </header>
        <div className={`${shared.pair} ${styles.experiences}`}>
          <article className={shared.panel}>
            <h3>Nairobi DevFest</h3>
            <p>App Factory helped 20 students attend Nairobi DevFest, where they joined the wider developer community to explore emerging technologies.</p>
          </article>
          <article className={shared.panel}>
            <h3>Google in Nairobi</h3>
            <p>App Factory hosted Google recruiters and arranged a student visit to Google. Programme leaders also attended an algorithms workshop at Google’s Nairobi offices to practise technical interviews.</p>
          </article>
        </div>
        <a className={styles.link} href="/partners">Explore ways to contribute <ArrowUpRight size={17} aria-hidden="true" /></a>
      </section>
      <StudioCallout />
    </div>
  );
}
