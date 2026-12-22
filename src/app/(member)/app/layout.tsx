import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      {children}
    </>
  );
}
