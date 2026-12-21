"use client";

import { useEffect } from "react";

export function OpenLinkedWeek() {
  useEffect(() => {
    function openWeek() {
      const match = /^#(week-\d+)$/.exec(window.location.hash);
      if (!match) return;
      const week = document.getElementById(match[1]);
      if (week instanceof HTMLDetailsElement) week.open = true;
    }

    openWeek();
    window.addEventListener("hashchange", openWeek);
    return () => window.removeEventListener("hashchange", openWeek);
  }, []);

  return null;
}
