import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@/styles/globals.css";
import { RevalidatePrivatePage } from "./revalidate-private-page";

export const metadata: Metadata = {
  title: { default: "ClubIQ", template: "%s | ClubIQ" },
  description: "App Factory’s club management and learning workspace.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <RevalidatePrivatePage />
        {children}
      </body>
    </html>
  );
}
