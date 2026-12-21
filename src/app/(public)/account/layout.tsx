import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-4xl gap-7 px-page py-section">
      <nav aria-label="Account navigation" className="flex flex-wrap gap-5 border-b border-border pb-4 font-semibold">
        <Link href="/account/applications">My applications</Link>
        <Link href="/account/profile">Profile</Link>
      </nav>
      {children}
    </div>
  );
}
