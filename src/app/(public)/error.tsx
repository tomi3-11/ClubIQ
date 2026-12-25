"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function PublicError({ retry }: { retry: () => void }) {
  return (
    <section className="mx-auto grid max-w-public justify-items-start gap-5 px-page py-section">
      <h1>Page unavailable</h1>
      <p className="text-muted">We couldn’t load this page. Check your connection and try again.</p>
      <div className="ui-actions">
        <Button onClick={retry}>Try again</Button>
        <Link href="/">Back to Home</Link>
      </div>
    </section>
  );
}
