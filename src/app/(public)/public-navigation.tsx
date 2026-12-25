"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { PublicLink } from "./public-links";
import styles from "./public.module.css";

export function PublicNavigation({ links, accountLink, joinHref }: {
  links: PublicLink[]; accountLink: PublicLink; joinHref?: string;
}) {
  const pathname = usePathname();
  const active = links.find(link => link.href === pathname || (link.href !== "/" && pathname.startsWith(link.href + "/")));
  const linksId = useId();
  const menuButton = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const Icon = open ? X : Menu;

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!nav.current?.contains(event.target as Node)) setOpen(false);
    }
    const desktop = window.matchMedia("(min-width: 70rem)");
    const close = () => setOpen(false);
    desktop.addEventListener("change", close);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    window.addEventListener("popstate", close);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      window.removeEventListener("popstate", close);
    };
  }, [open]);

  return (
    <nav ref={nav} className={styles.nav} aria-label="Public navigation" onKeyDown={event => {
      if (!open || event.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    }}>
      <Button ref={menuButton} className={styles.menuToggle} variant="outline" pill aria-expanded={open}
        aria-controls={linksId} onClick={() => setOpen(!open)}>
        <Icon aria-hidden="true" size={16} /> Menu
      </Button>
      <div id={linksId} className={styles.menu} data-open={open}>
        <ul className={styles.navList}>
          {links.map(({ href, label }) => (
            <li key={href}>
              <a href={href} aria-current={active?.href === href ? (href === pathname ? "page" : "location") : undefined}
                onClick={() => setOpen(false)}>{label}</a>
            </li>
          ))}
        </ul>
        <div className={styles.actions}>
          <ButtonLink href={accountLink.href} pill variant={joinHref ? "outline" : "primary"}
            onClick={() => setOpen(false)}>
            {accountLink.label} <ArrowUpRight size={16} aria-hidden="true" />
          </ButtonLink>
          {joinHref && <ButtonLink href={joinHref} pill onClick={() => setOpen(false)}
            aria-current={pathname === joinHref && !active ? "page" : undefined}>Join cohort</ButtonLink>}
        </div>
      </div>
    </nav>
  );
}
