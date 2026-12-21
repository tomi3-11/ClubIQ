"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./public.module.css";

const links = [
  { href: "/", label: "Home" },
  { href: "/roadmaps", label: "Roadmaps" },
  { href: "/cohorts", label: "Cohorts" },
  { href: "/account", label: "Account" },
];

export function PublicNavigation() {
  const pathname = usePathname();
  const linksId = useId();
  const [open, setOpen] = useState(false);
  const Icon = open ? X : Menu;

  return (
    <nav className={styles.nav} aria-label="Public navigation">
      <Button className={styles.menuToggle} variant="outline" aria-expanded={open} aria-controls={linksId}
        onClick={() => setOpen((value) => !value)}>
        <Icon aria-hidden="true" size={18} /> Menu
      </Button>
      <ul id={linksId} className={styles.navList} data-open={open}>
        {links.map(({ href, label }) => {
          const current = href === "/" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link href={href} aria-current={pathname === href ? "page" : current ? "location" : undefined} onClick={() => setOpen(false)}>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
