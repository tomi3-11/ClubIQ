import type { ReactNode } from "react";
import { ShellStart } from "@/app/shell-start";
import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { springIntake } from "@/shared/programme";
import { readAccount } from "./account/session";
import { readCohort } from "./data";
import { publishedNotice } from "./privacy/notice";
import { publicLinks } from "./public-links";
import { PublicNavigation } from "./public-navigation";
import styles from "./public.module.css";

function Brand() {
  return (
    <Link href="/" className={styles.brand}>
      <span className={styles.initials} aria-hidden="true">af</span>
      <span>App Factory<small>ClubIQ · USIU-Africa</small></span>
    </Link>
  );
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [account, { data: intake }] = await Promise.all([readAccount(), readCohort(springIntake.slug)]);
  const membership = account.state === "verified" ? account.me.membership : null;
  const accountLink = membership?.status === "ACTIVE"
    ? { href: membership.role === "LEADER" ? "/admin" : "/app", label: "Open ClubIQ" }
    : account.state === "verified"
      ? { href: "/account/applications", label: "My applications" }
      : { href: "/sign-in", label: "Sign in" };
  const studioHref = intake && `/register/${intake.slug}`;
  const joinHref = intake?.registrationOpen && publishedNotice() ? studioHref : undefined;
  const links = publicLinks();
  const groups = [
    { label: "Explore", links: links.slice(1, 5) },
    { label: "Community", links: [
      { label: "Student projects", href: "/community#projects" },
      { label: "Industry experience", href: "/community#industry" },
      { label: "Partners", href: "/partners" },
      { label: "How we learn", href: "/programs#method" },
    ] },
    { label: "Friday Studio", links: [
      { label: "Cohort details", href: studioHref ?? "/#intake-title" },
      { label: "Registration status", href: "/#intake-title" },
    ] },
  ];

  return (
    <div className="public-type flex min-h-svh flex-col">
      <ShellStart target="public-content" />
      <header id="site-top" className={styles.header} tabIndex={-1}>
        <div className={styles.headerInner}>
          <Brand />
          <PublicNavigation links={links} accountLink={accountLink} joinHref={joinHref} />
        </div>
      </header>
      <main id="public-content" tabIndex={-1} className="flex-1">{children}</main>
      <footer className={`surface-inverse ${styles.footer}`}>
        <div className={styles.footerInner}>
          <div className={styles.footerColumns}>
            <div className={styles.identity}>
              <Brand />
              <p>Student-led engineering<br />at USIU-Africa.</p>
            </div>
            {groups.map(group => (
              <nav key={group.label} aria-label={`Footer · ${group.label}`}>
                <p>{group.label}</p>
                {group.links.map(({ label, href }) => <a key={href} href={href}>{label}</a>)}
              </nav>
            ))}
          </div>
          <div className={styles.footerBase}>
            <span>App Factory · USIU-Africa</span>
            <Link href="/privacy">Privacy notice</Link>
            <a href="#site-top">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
