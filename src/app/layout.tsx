import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: "ClubIQ", template: "%s | ClubIQ" },
  description: "App Factory’s club management and learning workspace.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
