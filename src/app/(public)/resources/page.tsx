import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { CatalogueState } from "../catalogue";
import shared from "../learning.module.css";
import { readResources } from "./guides";
import { Shelf } from "./shelf";

export const metadata: Metadata = {
  title: "Resources",
  description: "Read practical engineering, research and interview guides alongside the App Factory roadmaps.",
};

export default async function ResourcesPage() {
  const { resources, unavailable } = await readResources();
  return (
    <div className={shared.page}>
      <section aria-label="Learning resources">
        <header className={shared.hero}>
          <p className={shared.label}>The resource shelf</p>
          <h1>Useful guides.<br />Less guesswork.</h1>
          <p className={shared.lead}>Find a weekly roadmap, prepare for a code review or practise a mock interview. Each guide connects to a session in the curriculum.</p>
        </header>
        {unavailable && <p className="mt-8" role="status">Some learning materials are temporarily unavailable. Please try again later.</p>}
        {resources.length ? <Shelf resources={resources} /> : !unavailable && (
          <div className="mt-10"><CatalogueState title="No published resources">Learning materials will appear here as the roadmaps are published.</CatalogueState></div>
        )}
      </section>
      <aside className={shared.notice}>
        <p>Preparing for a session? Check the date and topic for your next Wednesday or Friday.</p>
        <a href="/sessions">View sessions <ArrowRight size={18} aria-hidden="true" /></a>
      </aside>
    </div>
  );
}
