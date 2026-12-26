"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import { ArrowLeftRight, ChevronDown, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useSignOut } from "@/app/(public)/auth/sign-out";
import { Button } from "@/components/ui/button";
import type { NavigationProps } from "./workspace-navigation";
import { accountLinks, icons, workspaceNames } from "./workspace-pages";
import styles from "./workspace.module.css";

export function WorkspaceAccount({ view, leader, displayName }: Pick<NavigationProps, "view" | "leader" | "displayName">) {
  const { pending, error, signOut } = useSignOut();
  const admin = view === "leadership";
  const asMember = view === "member" && leader;
  const name = displayName?.trim();
  const initials = name?.split(/\s+/).filter((_, i, parts) => !i || i === parts.length - 1)
    .map(part => [...part][0]).join("").toUpperCase();
  const identity = <span className={styles.identity}>
    <strong>{name || "Account"}</strong>
    <small>{view === "regular" ? "Limited access" : workspaceNames[view]}</small>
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
            {accountLinks(asMember).map(({ id, label, href }) => {
              const Icon = icons[id];
              return <Menu.Item key={id} asChild>
                <Link href={href} className="ui-menu__item"><Icon size={18} aria-hidden="true" />{label}</Link>
              </Menu.Item>;
            })}
            {(admin || asMember) && <Menu.Item asChild>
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
