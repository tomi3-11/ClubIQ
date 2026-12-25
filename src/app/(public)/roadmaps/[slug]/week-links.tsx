"use client";

import { ChevronDown, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "../roadmap.module.css";

export function WeekNavigation({ weeks }: { weeks: { weekNumber: number; title: string }[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const jump = menu.current;
    function openWeek() {
      const id = window.location.hash.slice(1);
      if (!/^week-\d+$/.test(id)) return;
      const target = document.getElementById(id);
      if (!(target instanceof HTMLDetailsElement)) return;
      target.open = true;
      target.querySelector("summary")?.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    }
    // A second visit to the same fragment does not dispatch hashchange.
    function revisit(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest("a");
      if (link && link.href === window.location.href && !event.defaultPrevented &&
          !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) openWeek();
    }
    function dismiss(event: Event) {
      if (jump?.open && !jump.contains(event.target as Node)) jump.open = false;
    }
    openWeek();
    window.addEventListener("hashchange", openWeek);
    document.addEventListener("click", revisit);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      window.removeEventListener("hashchange", openWeek);
      document.removeEventListener("click", revisit);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  return (
    <details className={styles.jump} ref={menu} onKeyDown={event => {
      if (event.key === "Escape") {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary>Jump to a week <ChevronDown size={16} aria-hidden="true" /></summary>
      <nav aria-label="Roadmap weeks">
        {weeks.map(({ weekNumber, title }) => <a key={weekNumber} href={`#week-${weekNumber}`}
          onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            if (menu.current) menu.current.open = false;
          }}>
          <span>Week {weekNumber}</span> {title}
        </a>)}
      </nav>
    </details>
  );
}

export function WeekLink({ number }: { number: number }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  async function copy() {
    const url = new URL(window.location.href);
    url.hash = `week-${number}`;
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage("Link copied");
    } catch {
      window.location.hash = url.hash;
      setMessage("Copy the URL from your address bar");
    }
  }

  return <button type="button" onClick={copy}>
    <Link2 aria-hidden="true" size={16} /> <span aria-live="polite">{message || `Copy week ${number} link`}</span>
  </button>;
}
