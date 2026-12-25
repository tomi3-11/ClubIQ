import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { StudioCallout } from "../studio-callout";
import shared from "../learning.module.css";
import { Proposal } from "./proposal";
import styles from "./partners.module.css";

export const metadata: Metadata = {
  title: "Partners",
  description: "Explore how mentors and organisations can support App Factory students at USIU-Africa through technical reviews, tools, workshops and project feedback.",
};

const contributions = [
  {
    title: "Mentor a team",
    description: "Review a pull request with students. Ask them to explain a trade-off and help them find a missing test.",
    action: "Draft a mentoring offer",
    opening: "I’d like to mentor a Friday Studio team. We could review a pull request together and identify a test for an overlooked edge case.",
  },
  {
    title: "Provide tools and infrastructure",
    description: "Offer access to development tools or a practice environment where teams can test and deploy their work.",
    action: "Describe a resource",
    opening: "I can offer access to [tool or environment] for students working on the practice application. The access period and limits are [details].",
  },
  {
    title: "Host a workshop",
    description: "Bring a real engineering problem to a session. Walk through an example, then let students try a variation.",
    action: "Outline a workshop",
    opening: "I’d like to lead a hands-on workshop about [topic]. Students could work through [example] in pairs and compare approaches.",
  },
  {
    title: "Review a project idea",
    description: "Listen to a student pitch. Help the team test an assumption about the people they want to reach.",
    action: "Offer project feedback",
    opening: "I’d like to review a student project idea. My experience in [field] could help a team evaluate its evidence and choose a practical next test.",
  },
];

export default function PartnersPage() {
  return (
    <div className={shared.page}>
      <section aria-labelledby="partners">
        <header className={shared.hero}>
          <p className={shared.label}>Partners &amp; mentors</p>
          <h1 id="partners">Back the practice.<br />Believe in the builders.</h1>
          <p className={shared.lead}>App Factory welcomes mentors and organisations who want to help USIU-Africa students build, test and explain software together.</p>
        </header>
        <div className={styles.feature}>
          <p className={shared.label}>Partner with App Factory</p>
          <h2>Give students a problem worth solving.</h2>
          <p>Bring a technical challenge your team has faced. Share the constraints, hear how students would approach it and offer feedback on their choices.</p>
          <Proposal primary action="Draft a proposal" topic="Partner with App Factory"
            opening="I’d like to share an engineering challenge about [topic]. Students could explore [problem] and receive feedback on their approach." />
        </div>
      </section>

      <section aria-labelledby="contribute">
        <p className={shared.label}>Ways to contribute</p>
        <h2 id="contribute">Where could you help?</h2>
        <div className={`${shared.pair} ${styles.options}`}>
          {contributions.map(({ title, description, action, opening }) => (
            <article key={title} className={shared.panel}>
              <h3>{title}</h3>
              <p>{description}</p>
              <Proposal topic={title} action={action} opening={opening} />
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="planning" className={`${shared.pair} ${styles.planning}`}>
        <div className={shared.prose}>
          <p className={shared.label}>Planning a contribution</p>
          <h2 id="planning">Start with a student goal.</h2>
          <p>Choose a skill students can practise and a way to see what they learned. App Factory is student-led, so leave room for teams to make their own decisions.</p>
          <a className={styles.link} href="/community#industry">See past industry experiences <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
        <aside className={shared.panel}>
          <h3>What to include</h3>
          <ul>
            <li>The problem or skill you want to explore</li>
            <li>Time, tools and preparation you can offer</li>
            <li>How students will get feedback</li>
            <li>Any limits on sharing examples or student work</li>
          </ul>
        </aside>
      </section>
      <StudioCallout />
    </div>
  );
}
