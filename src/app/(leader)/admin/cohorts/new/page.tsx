import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { requireLeaderPage, semestersFor } from "../../data";
import { AdminPage, panel } from "../../presentation";
import { CohortForm } from "../cohort-form";

export const metadata: Metadata = { title: "Create cohort" };

export default async function NewCohort() {
  const account = await requireLeaderPage("/admin/cohorts/new");
  const semesters = await semestersFor(account);
  return (
    <AdminPage current="cohorts" title="Create cohort" crumbs={[{ href: "/admin/cohorts", text: "Cohorts" }]}>
      <section className={`${panel} max-w-3xl`}>
        {semesters.length ? <CohortForm semesters={semesters.map(({ id, name }) => ({ id, name }))} />
          : <><p>Create a semester to assign the cohort to.</p>
            <ButtonLink href="/admin/semesters" className="w-fit">Manage semesters</ButtonLink></>}
      </section>
    </AdminPage>
  );
}
