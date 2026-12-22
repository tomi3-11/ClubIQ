import type { ReactNode } from "react";
import Link from "next/link";
import { readAccount } from "./account/session";
import { readCohort, readOpenCohorts, readProgrammeRoadmaps } from "./data";
import { publishedNotice } from "./privacy/notice";
import { PublicNavigation } from "./public-navigation";
import { springIntake } from "@/shared/programme";
import styles from "./public.module.css";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [account, openCohorts, programme, intake] = await Promise.all([
    readAccount(),
    publishedNotice() ? readOpenCohorts() : undefined,
    readProgrammeRoadmaps(),
    readCohort(springIntake.slug),
  ]);
  const membership = account.state === "verified" ? account.me.membership : null;
  const accountLink = membership?.status === "ACTIVE"
    ? { href: membership.role === "LEADER" ? "/admin" : "/app", label: "Open ClubIQ" }
    : account.state === "verified"
      ? { href: "/account/applications", label: "My applications" }
      : { href: "/sign-in", label: "Sign in" };
  const open = openCohorts?.data?.data ?? [];
  const joinHref = open.length === 1 ? `/register/${open[0].slug}` : open.length > 1 ? "/cohorts?registration=open" : undefined;

  return (
    <div className={`${styles.publicSite} flex min-h-svh flex-col`}>
      <a className="skip-link" href="#public-content">Skip to content</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandName}>ClubIQ</span>
            <span className={styles.brandByline}>App Factory</span>
          </Link>
          <PublicNavigation accountLink={accountLink} joinHref={joinHref} />
        </div>
      </header>
      <main id="public-content" tabIndex={-1} className="flex-1">{children}</main>
      <footer className="surface-inverse">
        <div className="mx-auto flex max-w-public flex-wrap items-start justify-between gap-5 px-page py-10">
          <div className="grid gap-1"><p className="font-semibold">App Factory</p><p className="text-sm text-inverse-muted">USIU-Africa</p></div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-5 text-sm">
            <Link href="/roadmaps">Roadmaps</Link>
            <Link href="/cohorts">Cohorts</Link>
            {programme.data?.data.map((roadmap) => <Link key={roadmap.id} href={`/roadmaps/${roadmap.slug}`}>{roadmap.title}</Link>)}
            {intake.data && <Link href={`/register/${intake.data.slug}`}>Spring 2027 registration</Link>}
            <Link href="/privacy">Privacy notice</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
