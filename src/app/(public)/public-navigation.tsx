"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import styles from "./public.module.css";

const links = [
  { href: "/", label: "Home" },
  { href: "/roadmaps", label: "Roadmaps" },
  { href: "/cohorts", label: "Cohorts" },
];

export function PublicNavigation({ accountLink, joinHref }: {
  accountLink: { href: string; label: string }; joinHref?: string;
}) {
  const pathname = usePathname();
  const linksId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [openedAt, setOpenedAt] = useState<string>();
  const open = openedAt === pathname;
  const Icon = open ? X : Menu;

  return (
    <nav className={styles.nav} aria-label="Public navigation" onKeyDown={(event) => {
      if (!open || event.key !== "Escape") return;
      setOpenedAt(undefined);
      menuButton.current?.focus();
    }}>
      <Button ref={menuButton} className={styles.menuToggle} variant="outline" aria-expanded={open} aria-controls={linksId}
        onClick={() => setOpenedAt(open ? undefined : pathname)}>
        <Icon aria-hidden="true" size={18} /> Menu
      </Button>
      <ul id={linksId} className={styles.navList} data-open={open}>
        {[...links, accountLink].map(({ href, label }) => {
          const current = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)) ||
            (href === "/cohorts" && pathname.startsWith("/register/"));
          return (
            <li key={href}>
              <Link href={href} aria-current={pathname === href ? "page" : current ? "location" : undefined} onClick={() => setOpenedAt(undefined)}>
                {label}
              </Link>
            </li>
          );
        })}
        {joinHref && <li>
          <ButtonLink href={joinHref} pill onClick={() => setOpenedAt(undefined)}>Join cohort</ButtonLink>
        </li>}
      </ul>
    </nav>
  );
}
