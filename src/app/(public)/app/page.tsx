import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { pageCursor } from "../data";
import { AccountDate } from "../account/application-status";
import { eligibleEnrolment, requireAccount } from "../account/session";
import { ownEnrolments } from "@/server/modules/admissions/enrolments";

export const metadata: Metadata = { title: "Member workspace", robots: { index: false, follow: false } };

export default async function MemberWorkspace({ searchParams }: PageProps<"/app">) {
  const { cohort, cursor } = await searchParams;
  const selectedSlug = typeof cohort === "string" && /^[a-z0-9-]+$/.test(cohort) ? cohort : undefined;
  const account = await requireAccount(selectedSlug ? `/app?cohort=${selectedSlug}` : "/app");
  if (account.me.membership?.status !== "ACTIVE") redirect("/account/applications");
  const enrolment = selectedSlug ? await eligibleEnrolment(account, selectedSlug) : undefined;
  if (selectedSlug && !enrolment) redirect("/app");
  const { data, nextCursor } = enrolment ? { data: [enrolment], nextCursor: null } :
    await ownEnrolments(account.db, account.me.user.id, { eligibleOnly: true, after: pageCursor(cursor), limit: 12 });

  return (
    <section className="mx-auto grid max-w-4xl justify-items-start gap-6 px-page py-section">
      <h1 className="display-title">{enrolment ? enrolment.cohort.name : "Member workspace"}</h1>
      {data.length ? (
        <ul className="m-0 grid w-full list-none gap-4 p-0">
          {data.map((item) => (
            <li key={item.id} className="grid gap-3 rounded-editorial-card border border-border bg-surface p-6">
              {!enrolment && <h2>{item.cohort.name}</h2>}
              <p>{item.status === "COMPLETED" ? "Completed enrolment" : "Active enrolment"}</p>
              <p className="text-sm text-muted">Enrolled <AccountDate value={item.enrolledAt} /></p>
              <ButtonLink href={enrolment ? `/register/${item.cohort.slug}` : `/app?cohort=${item.cohort.slug}`}
                variant="outline" className="w-fit">{enrolment ? "Public cohort details" : "Open cohort"}</ButtonLink>
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">No eligible cohort enrolments to show.</p>}
      <nav aria-label="Workspace navigation" className="flex flex-wrap gap-3">
        {(enrolment || typeof cursor === "string") && <ButtonLink href="/app" variant="ghost">My cohorts</ButtonLink>}
        {nextCursor && <ButtonLink href={`/app?cursor=${nextCursor}`} variant="outline">Next page</ButtonLink>}
        <ButtonLink href="/account/applications" variant="outline">My applications</ButtonLink>
      </nav>
    </section>
  );
}
