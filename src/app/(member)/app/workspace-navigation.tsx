"use client";

import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import {
  Check, ChevronsUpDown, Layers3, LoaderCircle, Menu, PanelLeftClose, PanelLeftOpen, X,
} from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconButton } from "@/components/ui/button";
import { workspaceGroups, workspaceNames, icons, type Group, type WorkspaceView } from "./workspace-pages";
import { PageFinder } from "./page-finder";
import { WorkspaceAccount } from "./workspace-account";
import styles from "./workspace.module.css";

export type Scope = { id: string; name: string; detail?: string };
export type NavigationProps = {
  current: string; displayName: string | null; cohortId?: string; cohorts: Scope[]; view: WorkspaceView; leader?: boolean;
};

// No subscription is needed for a platform that stays constant for the page lifetime.
const subscribe = () => () => {};
const clientPlatform = () => /Mac|iPhone|iPad/.test(navigator.userAgent) ? "apple" : "other";
const serverPlatform = () => null;

function CohortSwitcher({ cohortId, cohorts, view, current }: NavigationProps) {
  if (view === "regular" || view === "account" || current === "settings" || current === "myApplications") return null;
  const admin = view === "leadership";
  // The directory is club-wide and the member report library has its own scope filters.
  if (!admin && (current === "members" || current === "reports")) return null;
  const selected = cohorts.find(cohort => cohort.id === cohortId);
  if (!selected) return null;
  const destination = (id: string) => {
    if (admin) {
      if (["sessions", "assignments", "applications", "attendance"].includes(current)) return `/admin/${current}?cohort=${id}`;
      if (current === "reports") return `/admin/reports?cohortId=${id}`;
      if (current === "cohorts") return `/admin/cohorts/${id}`;
      return `/admin?cohort=${id}`;
    }
    if (["roadmap", "sessions", "assignments", "progress"].includes(current)) return `/app/cohorts/${id}/${current}`;
    return `/app?cohort=${id}`;
  };

  const label = <>
    <Layers3 className={styles.scopeIcon} size={19} aria-hidden="true" />
    <span className={styles.scopeLabel}>
      <strong>{selected.name}</strong>
      {selected.detail && <small>{selected.detail}</small>}
    </span>
  </>;
  if (cohorts.length === 1) return <div className={styles.scope} title={selected.name}>{label}</div>;
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger className={styles.scope} title={selected.name}>
        <span className="sr-only">Switch cohort, </span>{label}
        <ChevronsUpDown size={16} aria-hidden="true" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className={`ui-menu ${styles.cohortMenu}`} align="start" sideOffset={6} collisionPadding={12}>
          <Dropdown.Label className={styles.groupTitle}>Switch cohort</Dropdown.Label>
          {cohorts.map(item => <Dropdown.Item key={item.id} asChild>
            <Link href={destination(item.id)} aria-current={item.id === cohortId ? "true" : undefined}
              className="ui-menu__item justify-between gap-3 no-underline">
              <span>{item.name}{item.detail && <span className="block text-xs text-muted">{item.detail}</span>}</span>
              {item.id === cohortId && <Check size={16} aria-hidden="true" className="shrink-0" />}
            </Link>
          </Dropdown.Item>)}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return <>
    <span role="status" className="sr-only">{pending ? "Loading page…" : ""}</span>
    {pending && <LoaderCircle size={14} className="ui-spin" aria-hidden="true" />}
  </>;
}

function WorkspaceLinks({ current, workspace, groups, compact, onNavigate }: {
  current: string; workspace: string; groups: Group[]; compact?: boolean; onNavigate?: () => void;
}) {
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = menu.current;
    const active = nav?.querySelector('[aria-current="page"]');
    if (!nav || !active) return;
    // Keep the current link in view without moving the page or taking keyboard focus.
    const observer = new ResizeObserver(() => {
      const bounds = nav.getBoundingClientRect();
      const link = active.getBoundingClientRect();
      if (link.bottom > bounds.bottom || link.top < bounds.top) {
        nav.scrollTop += link.top - bounds.top - (bounds.height - link.height) / 2;
      }
    });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [current]);

  return (
    <nav ref={menu} aria-label={workspace} className={styles.links}>
      {groups.map(({ label, links }) => (
        <div key={links[0].id}>
          {label && <p className={styles.groupTitle}>{label}</p>}
          <ul>
            {links.map(({ label, href, id }) => {
              const Icon = icons[id];
              return (
                <li key={id}>
                  <Link href={href} onNavigate={onNavigate} aria-current={current === id ? "page" : undefined}>
                    <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                    <span className={compact ? styles.compactLabel : undefined}>{label}</span>
                    <NavigationProgress />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/" className={styles.brand} onNavigate={onNavigate} aria-label="ClubIQ · App Factory home">
      <span className={styles.mark} aria-hidden="true">af</span>
      <span className={compact ? "sr-only" : undefined}>ClubIQ<small>App Factory</small></span>
    </Link>
  );
}

export function WorkspaceNavigation({ initialCompact, ...props }: NavigationProps & { initialCompact: boolean }) {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sidebarButton = useRef<HTMLButtonElement>(null);
  const [compact, setCompact] = useState(initialCompact);
  const platform = useSyncExternalStore(subscribe, clientPlatform, serverPlatform);
  const loading = platform === null;
  const groups = workspaceGroups(props);
  const workspace = workspaceNames[props.view];
  const links = { current: props.current, workspace, groups };
  const toggleLabel = compact ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = compact ? PanelLeftOpen : PanelLeftClose;

  function toggleSidebar() {
    setCompact(!compact);
    document.cookie = `clubiq-sidebar=compact; Path=/; SameSite=Lax; Max-Age=${compact ? 0 : 31536000}`;
  }

  useEffect(() => {
    const trigger = menuButton.current;
    if (!open || !trigger) return;
    // Follow the CSS breakpoint even if text zoom changes the available space.
    const observer = new ResizeObserver(() => {
      if (!trigger.offsetWidth) setOpen(false);
    });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [open]);
  return (
    <>
      <aside className={styles.sidebar} data-compact={compact}>
        <div className={styles.sidebarInner}>
          <Brand compact={compact} />
          <WorkspaceLinks {...links} compact={compact} />
        </div>
      </aside>
      <header className={styles.topbar} inert={loading} aria-hidden={loading || undefined}>
        <IconButton ref={sidebarButton} className={styles.collapse} label={toggleLabel} title={toggleLabel} onClick={toggleSidebar}>
          <ToggleIcon size={20} aria-hidden="true" />
        </IconButton>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <IconButton ref={menuButton} className={styles.menuButton} label="Menu"><Menu size={22} aria-hidden="true" /></IconButton>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="ui-overlay" />
            <Dialog.Content className={`ui-dialog ${styles.drawer}`} onCloseAutoFocus={event => {
              if (sidebarButton.current?.offsetWidth) {
                event.preventDefault();
                sidebarButton.current.focus();
              }
            }}>
              <div className={styles.drawerHeading}>
                <Brand onNavigate={() => setOpen(false)} />
                <Dialog.Close asChild><IconButton label="Close menu"><X size={20} aria-hidden="true" /></IconButton></Dialog.Close>
              </div>
              <Dialog.Title className="sr-only">{workspace}</Dialog.Title>
              <Dialog.Description className="sr-only">Navigate to a workspace page</Dialog.Description>
              <WorkspaceLinks {...links} onNavigate={() => setOpen(false)} />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <CohortSwitcher {...props} />
        <span className={styles.workspaceName}>{workspace}</span>
        <PageFinder groups={groups} current={props.current} shortcut={platform === "apple" ? "⌘ K" : "Ctrl K"} />
        <WorkspaceAccount view={props.view} leader={props.leader} displayName={props.displayName} />
      </header>
    </>
  );
}
