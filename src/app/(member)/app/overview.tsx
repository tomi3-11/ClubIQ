import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { OverviewIllustration } from "./overview-illustration";
import styles from "./overview.module.css";

export function Spotlight({ icon: Icon, label, title, href, action, leader, children }: {
  icon: LucideIcon; label: string; title: string; href: string; action: string; leader?: boolean; children: ReactNode;
}) {
  return (
    <section className={`surface-inverse ${styles.spotlight}`} aria-labelledby="spotlight-label spotlight-title">
      <div className={styles.intro}>
        <p className={styles.eyebrow} id="spotlight-label"><Icon size={17} aria-hidden="true" />{label}</p>
        <h2 id="spotlight-title">{title}</h2>
        <div className={styles.details}>{children}</div>
      </div>
      <Link href={href} className={`ui-button ui-button--accent ${styles.action}`}>
        {action}<ArrowRight size={17} aria-hidden="true" />
      </Link>
      <OverviewIllustration leader={leader} />
    </section>
  );
}

export function OverviewLink({ href, compact, children }: { href: string; compact?: string; children: string }) {
  return <Link href={href} className={styles.link} aria-label={compact ? children : undefined}>
    {compact ? <><span className={styles.longLabel}>{children}</span><span className={styles.shortLabel}>{compact}</span></> : children}
    <ArrowRight size={16} aria-hidden="true" />
  </Link>;
}
