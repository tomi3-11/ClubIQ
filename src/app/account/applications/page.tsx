import { ArrowRight, ChevronRight, Files } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { pageCursor } from "@/app/(public)/data";
import { ButtonLink } from "@/components/ui/button";
import { browseApplications } from "@/server/modules/admissions/applications";
import { AccountWorkspace, inMemberView } from "../account-workspace";
import { AccountDate, ApplicationStatus } from "../application-status";
import { applicationsHref } from "../links";
import { requireAccount } from "../session";
import styles from "../account.module.css";

export const metadata: Metadata = { title: "My applications" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/account/applications">) {
  const { cursor, workspace } = await searchParams;
  const account = await requireAccount(applicationsHref({ asMember: workspace === "member" }));
  const { db, me } = account;
  const asMember = inMemberView(account, workspace);
  const { data, nextCursor } = await browseApplications(db, { userId: me.user.id }, {
    limit: 12, after: pageCursor(cursor),
  });

  return (
    <AccountWorkspace account={account} asMember={asMember} current="myApplications" title="My applications">
      {me.membership && me.membership.status !== "ACTIVE" && (
        <p className="text-muted">Your club membership is inactive. Contact a club leader if you need help with access.</p>
      )}
      {data.length ? (
        <ul className={styles.applications}>
          {data.map(application => (
            <li key={application.id}>
              <Link className={styles.entry} href={applicationsHref({ id: application.id, asMember })}>
                <div className="grid min-w-0 gap-1">
                  <h2>{application.cohort.name}</h2>
                  <p className="text-sm text-muted">Submitted <AccountDate value={application.submittedAt} /></p>
                </div>
                <ApplicationStatus status={application.status} />
                <ChevronRight size={20} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <section className={`${styles.panel} justify-items-start`}>
          <span className={styles.icon}><Files size={22} aria-hidden /></span>
          <h2>{cursor ? "No applications on this page" : "No applications yet"}</h2>
          {!cursor && <>
            <p className="text-muted">Your submitted applications and decisions will appear here.</p>
            {!me.membership && <ButtonLink href="/app">Friday Studio registration<ArrowRight size={16} aria-hidden /></ButtonLink>}
            {me.membership?.status === "ACTIVE" && <ButtonLink href="/cohorts" variant="outline">Explore cohorts</ButtonLink>}
          </>}
        </section>
      )}
      {(nextCursor || typeof cursor === "string") && (
        <nav aria-label="Application pages" className="flex flex-wrap gap-3">
          {typeof cursor === "string" && <ButtonLink href={applicationsHref({ asMember })} variant="ghost">First page</ButtonLink>}
          {nextCursor && <ButtonLink href={applicationsHref({ cursor: nextCursor, asMember })} variant="outline">Next page</ButtonLink>}
        </nav>
      )}
    </AccountWorkspace>
  );
}
