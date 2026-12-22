import type { Metadata } from "next";
import Link from "next/link";
import { Catalogue, CatalogueNavigation, CatalogueState, CohortCard } from "../catalogue";
import { readCohorts } from "../data";
import { publishedNotice } from "../privacy/notice";

export const metadata: Metadata = { title: "Cohorts" };

export default async function CohortsPage({ searchParams }: PageProps<"/cohorts">) {
  const { cursor, registration } = await searchParams;
  const noticeAvailable = Boolean(publishedNotice());
  const openOnly = noticeAvailable && registration === "open";
  const { data } = await readCohorts(12, cursor, openOnly);

  return (
    <Catalogue title="Cohorts" description="Find App Factory cohorts and see when applications open.">
      {noticeAvailable && <nav aria-label="Filter cohorts" className="ui-actions">
        <Link href="/cohorts" className={`ui-button ui-button--pill ui-button--${openOnly ? "outline" : "primary"}`}
          aria-current={openOnly ? undefined : "page"}>All cohorts</Link>
        <Link href="/cohorts?registration=open" className={`ui-button ui-button--pill ui-button--${openOnly ? "primary" : "outline"}`}
          aria-current={openOnly ? "page" : undefined}>Applications open</Link>
      </nav>}
      {!data ? (
        <CatalogueState title="Listings unavailable">Cohorts could not be loaded. Try again in a moment.</CatalogueState>
      ) : data.data.length ? (
        <section aria-labelledby="available-cohorts">
          <h2 id="available-cohorts" className="sr-only">Published cohorts</h2>
          <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2">
            {data.data.map((cohort) => <li key={cohort.id}><CohortCard cohort={cohort} noticeAvailable={noticeAvailable} /></li>)}
          </ul>
        </section>
      ) : (
        <CatalogueState title={openOnly ? "No cohorts accepting applications" : "No published cohorts"}>
          {openOnly ? "Check all cohorts for upcoming registration dates." : "Published cohorts and registration dates will appear here."}
        </CatalogueState>
      )}
      <CatalogueNavigation href="/cohorts" cursor={cursor} nextCursor={data?.nextCursor}
        query={openOnly ? { registration: "open" } : undefined} related={{ href: "/roadmaps", label: "View roadmaps" }} />
    </Catalogue>
  );
}
