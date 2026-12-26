import type { ReactNode } from "react";
import { Workspace, WorkspaceShell } from "@/app/(member)/app/workspace";
import { hasActiveMembership, type Account } from "./session";

// This preference only keeps a leader in the member view after switching workspaces.
export function inMemberView(account: Account, workspace: string | string[] | undefined) {
  return hasActiveMembership(account) && account.me.membership.role === "LEADER" && workspace === "member";
}

export function AccountWorkspace({ account, asMember, current, ...page }: {
  account: Account; asMember: boolean; current: "settings" | "myApplications"; title: string;
  crumbs?: { href: string; text: string }[]; children: ReactNode;
}) {
  const { membership, user } = account.me;
  const leader = membership?.status === "ACTIVE" && membership.role === "LEADER";
  if (hasActiveMembership(account) && (!leader || asMember)) {
    return <Workspace account={account} current={current} {...page} />;
  }
  const view = leader ? "leadership" : membership ? "account" : "regular";
  return <WorkspaceShell {...page} navigation={{ current, view, displayName: user.displayName, cohorts: [] }} />;
}
