import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { browseApplications } from "@/server/modules/admissions/applications";
import { pageCursor } from "../../data";
import { AccountDate, ApplicationStatus } from "../application-status";
import { requireAccount } from "../session";

export const metadata: Metadata = { title: "My applications" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/account/applications">) {
  const { db, me } = await requireAccount("/account/applications");
  const { cursor } = await searchParams;
  const { data, nextCursor } = await browseApplications(db, { userId: me.user.id }, {
    limit: 12, after: pageCursor(cursor),
  });
  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="display-title">My applications</h1>
        {me.membership?.status === "ACTIVE" && <ButtonLink href="/app" variant="outline">Open member workspace</ButtonLink>}
      </div>
      {data.length ? (
        <ul className="m-0 grid list-none gap-3 p-0">
          {data.map((application) => (
            <li key={application.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-editorial-card border border-border bg-surface p-5">
              <div className="grid gap-2">
                <h2 className="text-lg"><Link href={`/account/applications/${application.id}`}>{application.cohort.name}</Link></h2>
                <p className="text-sm text-muted">Submitted <AccountDate value={application.submittedAt} /></p>
              </div>
              <ApplicationStatus status={application.status} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid justify-items-start gap-4 rounded-editorial-card border border-border bg-sage p-6">
          <p className="text-muted">No applications to show.</p>
          <ButtonLink href="/cohorts" variant="outline">Explore cohorts</ButtonLink>
        </div>
      )}
      {(nextCursor || typeof cursor === "string") && (
        <nav aria-label="Application pages" className="flex flex-wrap gap-3">
          {typeof cursor === "string" && <ButtonLink href="/account/applications" variant="ghost">First page</ButtonLink>}
          {nextCursor && <ButtonLink href={`/account/applications?cursor=${nextCursor}`} variant="outline">Next page</ButtonLink>}
        </nav>
      )}
    </section>
  );
}
