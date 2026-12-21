import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { CohortCard, RoadmapCards } from "./catalogue";
import { readCohorts, readRoadmaps } from "./data";

export default async function HomePage() {
  const [{ data: roadmaps }, { data: cohorts }] = await Promise.all([readRoadmaps(2), readCohorts(1, undefined, true)]);
  const openCohort = cohorts?.data[0];

  return (
    <div className="mx-auto grid max-w-public gap-12 px-page py-section lg:gap-16">
      <section className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr] md:gap-12 lg:min-h-[23rem]">
        <div className="grid min-w-0 justify-items-start gap-4">
          <p className="text-sm font-semibold text-muted">App Factory · USIU-Africa</p>
          <h1 className="display-title">ClubIQ</h1>
          <p className="max-w-[38ch] text-lg text-muted">
            Learn and build with App Factory. Explore what we teach and find your next cohort.
          </p>
          <div className="ui-actions">
            <ButtonLink href={openCohort ? `/register/${openCohort.slug}` : "/cohorts"} variant="accent" pill>
              {openCohort ? "Apply now" : "Explore cohorts"}
            </ButtonLink>
            <ButtonLink href="/roadmaps" variant="outline" pill>View roadmaps</ButtonLink>
          </div>
        </div>
        <section className="surface-inverse grid min-w-0 justify-items-start gap-4 rounded-editorial-card p-6 sm:p-8"
          aria-labelledby="learning-title">
          <h2 id="learning-title">Learn by building</h2>
          <p className="text-inverse-muted">Practise problem solving and see how App Factory’s tracks organise topics, sessions, and milestones.</p>
          {openCohort && (
            <ButtonLink href="/cohorts?registration=open" variant="accent" pill>
              View open cohorts <ArrowRight size={18} aria-hidden="true" />
            </ButtonLink>
          )}
        </section>
      </section>
      {!!roadmaps?.data.length && (
        <section className="grid gap-5" aria-labelledby="tracks-title">
          <h2 id="tracks-title">Learning tracks</h2>
          <RoadmapCards roadmaps={roadmaps.data} />
        </section>
      )}
      {openCohort && (
        <section className="grid gap-5" aria-labelledby="cohort-title">
          <h2 id="cohort-title">Open registration</h2>
          <CohortCard cohort={openCohort} featured />
        </section>
      )}
      <section className="grid max-w-[64ch] gap-3" aria-labelledby="joining-title">
        <h2 id="joining-title">How to join a cohort</h2>
        <p className="text-muted">Verify a personal email, submit your application, and follow its review in your ClubIQ account.</p>
      </section>
    </div>
  );
}
