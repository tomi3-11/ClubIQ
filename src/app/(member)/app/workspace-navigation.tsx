"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { WorkspaceAccount } from "./workspace-account";

type Cohort = { id: string; name: string; completed: boolean };
type Props = { current: string; cohortId?: string; cohorts: Cohort[]; admin?: boolean; leader?: boolean };

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return <>
    <span role="status" className="sr-only">{pending ? "Loading page…" : ""}</span>
    <span aria-hidden="true" className={`size-2 shrink-0 rounded-full bg-current transition-opacity delay-150 ${pending ? "opacity-70" : "opacity-0"}`} />
  </>;
}

function WorkspaceLinks({ current, cohortId, cohorts, admin, onNavigate }: Props & { onNavigate?: () => void }) {
  const overview = cohortId ? `/app?cohort=${cohortId}` : "/app";
  const scope = cohortId ? `?cohort=${cohortId}` : "";
  const reportScope = cohortId ? `?cohortId=${cohortId}` : "";
  const learning = [
    { label: "Overview", href: overview, id: "overview" },
    ...cohortId ? [
      { label: "Roadmap", href: `/app/cohorts/${cohortId}/roadmap`, id: "roadmap" },
      { label: "Sessions", href: `/app/cohorts/${cohortId}/sessions`, id: "sessions" },
      { label: "Assignments", href: `/app/cohorts/${cohortId}/assignments`, id: "assignments" },
      { label: "Progress", href: `/app/cohorts/${cohortId}/progress`, id: "progress" },
    ] : [],
  ];
  const club = [
    { label: "Reports", href: "/app/reports", id: "reports" },
    { label: "Members", href: "/app/members", id: "members" },
  ];
  const groups = admin ? [
    { label: "", links: [{ label: "Overview", href: `/admin${scope}`, id: "overview" }] },
    { label: "Club", links: [
      { label: "Members", href: "/admin/members", id: "members" },
      { label: "Invitations", href: "/admin/members/invites", id: "invites" },
      { label: "Semesters", href: "/admin/semesters", id: "semesters" },
      { label: "Cohorts", href: "/admin/cohorts", id: "cohorts" },
      { label: "Applications", href: `/admin/applications${scope}`, id: "applications" },
    ] },
    { label: "Programme", links: [
      { label: "Roadmaps", href: "/admin/roadmaps", id: "roadmaps" },
      { label: "Sessions", href: `/admin/sessions${scope}`, id: "sessions" },
      { label: "Assignments", href: `/admin/assignments${scope}`, id: "assignments" },
    ] },
    { label: "Operations", links: [
      { label: "Reports", href: `/admin/reports${reportScope}`, id: "reports" },
      { label: "Attendance", href: `/admin/attendance${scope}`, id: "attendance" },
      { label: "Partners & contracts", href: "/admin/partners", id: "partners" },
      { label: "Audit", href: "/admin/audit", id: "audit" },
    ] },
  ] : [{ label: "Learn", links: learning }, { label: "Club", links: club }];

  return (
    <div className="grid content-start gap-5">
      {cohorts.length > 1 && (
        <form method="get" action="/app" className="grid gap-2">
          <label className="ui-field__label">
            Cohort
            <select className="ui-control mt-2 min-w-0" name="cohort" defaultValue={cohortId}>
              {cohorts.map((item) => <option key={item.id} value={item.id}>{item.name}{item.completed ? " (completed)" : ""}</option>)}
            </select>
          </label>
          <Button type="submit" variant="outline">Switch cohort</Button>
        </form>
      )}
      <nav aria-label={admin ? "Leadership workspace" : "Member workspace"} className="grid gap-4">
        {groups.map(({ label, links }) => (
          <div className="border-b border-border pb-3 last:border-0" key={links[0].id}>
            {label && <p className="mono-label mb-1 px-3 font-semibold text-muted">{label}</p>}
            <ul className="m-0 list-none p-0">
            {links.map(({ label, href, id }) => (
              <li key={id}>
                <Link href={href} onClick={onNavigate} aria-current={current === id ? "page" : undefined}
                  className={`flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-sm font-semibold no-underline ${current === id ? "bg-primary text-on-primary!" : "hover:bg-sage"}`}>
                  {label}<NavigationProgress />
                </Link>
              </li>
            ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

export function WorkspaceNavigation(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="hidden border-r border-border bg-surface p-5 lg:grid lg:content-start lg:gap-6">
        <Link href="/" className="text-lg font-semibold no-underline">ClubIQ <span className="block text-xs text-muted">App Factory</span></Link>
        <WorkspaceLinks key={props.cohortId} {...props} />
      </aside>
      <header className="flex items-center gap-2 border-b border-border bg-surface px-4 py-2 lg:hidden">
        <Link href="/" className="me-auto font-semibold no-underline">ClubIQ</Link>
        <WorkspaceAccount admin={props.admin} leader={props.leader} />
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild><Button variant="outline"><Menu size={18} aria-hidden="true" /> Menu</Button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="ui-overlay" />
            <Dialog.Content className="ui-dialog ui-dialog--drawer">
              <div className="ui-dialog__heading">
                <Dialog.Title>ClubIQ</Dialog.Title>
                <Dialog.Close asChild><IconButton label="Close menu"><X size={20} aria-hidden="true" /></IconButton></Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">Workspace navigation and cohort selection</Dialog.Description>
              <div className="ui-dialog__body"><WorkspaceLinks {...props} onNavigate={() => setOpen(false)} /></div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </header>
    </>
  );
}
