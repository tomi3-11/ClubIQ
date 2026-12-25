import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ShellStart } from "@/app/shell-start";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MemberLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShellStart target="workspace-content" />
      {children}
    </>
  );
}
