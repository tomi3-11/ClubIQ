import type { Metadata } from "next";
import { idParam } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ConfirmMutation } from "../../actions";
import { cohortFor, requireLeaderPage, semestersFor } from "../../data";
import { AdminPage, panel, StateLabel } from "../../presentation";
import { CohortForm, RegistrationLink } from "../cohort-form";
import { CohortNav } from "../cohort-nav";

export const metadata: Metadata = { title: "Manage cohort" };
const transitions = {
  DRAFT: { target: "UPCOMING", label: "Publish cohort", description: "The cohort will appear in the public catalogue. Applications open only during the enabled registration window." },
  UPCOMING: { target: "ACTIVE", label: "Activate cohort", description: "This changes the cohort lifecycle to active. The registration window and settings still apply." },
  ACTIVE: { target: "COMPLETED", label: "Complete cohort", description: "Registration closes and active enrolments become completed. Eligible members retain read-only learning history." },
  COMPLETED: { target: "ARCHIVED", label: "Archive cohort", description: "The cohort is removed from the public catalogue. Historical records are retained." },
  ARCHIVED: undefined,
};

export default async function CohortPage({ params }: PageProps<"/admin/cohorts/[cohortId]">) {
  const id = idParam((await params).cohortId);
  const account = await requireLeaderPage(`/admin/cohorts/${id}`);
  const [cohort, semesters] = await Promise.all([cohortFor(account, id), semestersFor(account)]);
  const transition = transitions[cohort.lifecycle];
  const editable = cohort.lifecycle !== "ARCHIVED";
  const published = !!cohort.publishedAt && editable;
  const registration = cohort.lifecycle === "UPCOMING" || cohort.lifecycle === "ACTIVE";
  return (
    <AdminPage current="cohorts" cohortId={id} title={cohort.name} crumbs={[{ href: "/admin/cohorts", text: "Cohorts" }]}>
      <CohortNav id={id} current="Overview" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={panel}>
          <h2>{editable ? "Cohort settings" : "Archived cohort"}</h2>
          {editable ? <CohortForm cohort={cohort} semesters={semesters.map(({ id, name }) => ({ id, name }))} />
            : <p className="whitespace-pre-wrap break-words">{cohort.description}</p>}
        </section>
        <section className={panel}>
          <h2>Publication and registration</h2>
          <StateLabel value={cohort.lifecycle} />
          <p>{cohort.registrationOpen ? "Applications open" : "Applications closed"}</p>
          <dl className="grid gap-2 text-sm">
            <div><dt className="font-semibold">Registration window</dt>
              <dd>{cohort.registrationOpensAt && cohort.registrationClosesAt
                ? <><WorkspaceTime value={cohort.registrationOpensAt} /> – <WorkspaceTime value={cohort.registrationClosesAt} /></>
                : "Dates to be confirmed"}</dd></div>
            <div><dt className="font-semibold">Active enrolments</dt><dd>{cohort.counts.activeEnrolments}
              {cohort.capacity !== null && ` of ${cohort.capacity} places`}</dd></div>
            <div><dt className="font-semibold">Applications</dt><dd>{cohort.counts.applications}</dd></div>
          </dl>
          {published && <RegistrationLink slug={cohort.slug} />}
          {registration && cohort.registrationOpensAt && cohort.registrationClosesAt && <div><ConfirmMutation label={cohort.registrationEnabled ? "Close registration" : "Enable registration"}
            description={cohort.registrationEnabled ? "Stop new applications and edits. Existing applications remain in the review queue."
              : "Allow applications during the configured registration window."}
            path={`/admin/cohorts/${id}`} method="PATCH" body={{ version: cohort.version, registrationEnabled: !cohort.registrationEnabled }} /></div>}
          {transition && <div><ConfirmMutation label={transition.label} description={transition.description}
            path={`/admin/cohorts/${id}/transition`} body={{ version: cohort.version, lifecycle: transition.target }} /></div>}
        </section>
      </div>
    </AdminPage>
  );
}
