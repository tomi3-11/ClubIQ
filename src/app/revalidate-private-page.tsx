"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { privateAccessDeniedEvent } from "@/shared/api-request";

const privatePath = /^\/(account|admin|app)(?:\/|$)/;

export function RevalidatePrivatePage() {
  const router = useRouter();
  const pathname = usePathname();
  const renderedPath = useRef(pathname);

  useEffect(() => {
    renderedPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    function restoreHistory(event: PopStateEvent) {
      const { pathname, hash } = window.location;
      // A history entry can still hold the server payload from before a role change.
      if (!privatePath.test(pathname) || (hash && pathname === renderedPath.current)) return;
      event.stopImmediatePropagation();
      window.location.reload();
    }

    function restoreDocument(event: PageTransitionEvent) {
      if (event.persisted && privatePath.test(window.location.pathname)) window.location.reload();
    }

    function revisitTab() {
      if (document.visibilityState === "visible") refreshPrivatePage();
    }

    function refreshPrivatePage() {
      if (privatePath.test(window.location.pathname)) router.refresh();
    }

    window.addEventListener("popstate", restoreHistory, true);
    window.addEventListener("pageshow", restoreDocument);
    window.addEventListener(privateAccessDeniedEvent, refreshPrivatePage);
    document.addEventListener("visibilitychange", revisitTab);
    return () => {
      window.removeEventListener("popstate", restoreHistory, true);
      window.removeEventListener("pageshow", restoreDocument);
      window.removeEventListener(privateAccessDeniedEvent, refreshPrivatePage);
      document.removeEventListener("visibilitychange", revisitTab);
    };
  }, [router]);

  return null;
}
