"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import { ArrowLeftRight, ChevronDown, CircleUserRound, Files, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useSignOut } from "@/app/(public)/auth/sign-out";
import { Button } from "@/components/ui/button";
import type { NavigationProps } from "./workspace-navigation";
import styles from "./workspace.module.css";

export function WorkspaceAccount({ admin, leader, displayName }: Pick<NavigationProps, "admin" | "leader" | "displayName">) {
  const { pending, error, signOut } = useSignOut();
  const name = displayName?.trim();
  const initials = name?.split(/\s+/).filter((_, i, parts) => !i || i === parts.length - 1)
    .map(part => [...part][0]).join("").toUpperCase();
  const identity = <span className={styles.identity}>
    <strong>{name || "Account"}</strong>
    <small>{admin ? "Leadership workspace" : "Member workspace"}</small>
  </span>;
  return (
    <div className={styles.account}>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          <Button variant="ghost" aria-label={pending ? "Signing out" : "Account"} pending={pending} pendingLabel="Signing out…">
            <span className={styles.avatar} aria-hidden="true">{initials || <UserRound size={18} />}</span>
            {identity}
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={8} collisionPadding={12} className={`ui-menu ${styles.accountMenu}`} aria-label="Account actions">
            <Menu.Label className={styles.accountLabel}>{identity}</Menu.Label>
            <Menu.Item asChild>
              <Link href="/account/profile" className="ui-menu__item"><CircleUserRound size={18} aria-hidden="true" />Profile</Link>
            </Menu.Item>
            <Menu.Item asChild>
              <Link href="/account/applications" className="ui-menu__item"><Files size={18} aria-hidden="true" />My applications</Link>
            </Menu.Item>
            {(admin || leader) && <Menu.Item asChild>
              <Link href={admin ? "/app" : "/admin"} className="ui-menu__item">
                <ArrowLeftRight size={18} aria-hidden="true" />{admin ? "Member workspace" : "Leadership workspace"}
              </Link>
            </Menu.Item>}
            <Menu.Separator className={styles.separator} />
            <Menu.Item className="ui-menu__item" disabled={pending} onSelect={signOut}>
              <LogOut size={18} aria-hidden="true" />Sign out
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {error && <p role="alert" className="ui-field__error absolute end-0 top-full z-10 mt-2 w-56 rounded-lg border border-border bg-surface p-3">
        {error}
      </p>}
    </div>
  );
}
