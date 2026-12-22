"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <main id="workspace-content" tabIndex={-1} className="mx-auto grid max-w-2xl justify-items-start gap-4 px-page py-section">
      <h1 className="display-title">Workspace unavailable</h1>
      <p>ClubIQ couldn’t load this page. Try again in a moment.</p>
      <Button onClick={retry}>Try again</Button>
      <Link href="/account/applications">My applications</Link>
    </main>
  );
}
