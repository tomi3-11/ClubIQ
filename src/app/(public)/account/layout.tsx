import type { Metadata } from "next";
import { AccountNavigation } from "./account-navigation";
import type { ReactNode } from "react";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-4xl gap-7 px-page py-section">
      <AccountNavigation />
      {children}
    </div>
  );
}
