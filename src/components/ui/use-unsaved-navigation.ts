"use client";

import { useEffect, useEffectEvent } from "react";

export function useUnsavedNavigation(dirty: boolean, message: string) {
  const warn = useEffectEvent(() => window.confirm(message));
  useEffect(() => {
    if (!dirty) return;

    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function checkLink(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        link.origin !== window.location.origin ||
        (link.pathname === window.location.pathname && link.search === window.location.search)) return;
      if (!warn()) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", checkLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", checkLink, true);
    };
  }, [dirty]);
}
