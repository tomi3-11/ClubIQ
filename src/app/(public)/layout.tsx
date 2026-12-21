import type { ReactNode } from "react";
import Link from "next/link";
import { PublicNavigation } from "./public-navigation";
import styles from "./public.module.css";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <a className="skip-link" href="#public-content">Skip to content</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand}>App Factory</Link>
          <PublicNavigation />
        </div>
      </header>
      <main id="public-content" tabIndex={-1} className="flex-1">{children}</main>
      <footer className="surface-inverse">
        <div className="mx-auto flex max-w-public flex-wrap items-center justify-between gap-4 px-page py-8">
          <p className="font-semibold">App Factory</p>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-5 text-sm">
            <Link href="/roadmaps">Roadmaps</Link>
            <Link href="/cohorts">Cohorts</Link>
            <Link href="/privacy">Privacy notice</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
