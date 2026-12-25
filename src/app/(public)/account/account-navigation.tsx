"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../public.module.css";

export function AccountNavigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account navigation" className="border-b border-border">
      <ul className={styles.navList}>
        {[["My applications", "/account/applications"], ["Profile", "/account/profile"]].map(([label, href]) => (
          <li key={href}><Link href={href} aria-current={pathname === href ? "page" :
            pathname.startsWith(href + "/") ? "location" : undefined}>{label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
