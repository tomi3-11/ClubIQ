import {
  BookOpenText, CalendarDays, CalendarRange, ChartNoAxesColumn, ClipboardCheck, FileText, GraduationCap,
  Files, Handshake, LayoutDashboard, ListChecks, MailPlus, Map, ScrollText, Settings, Users,
} from "lucide-react";
import { applicationsHref, profileHref } from "@/app/account/links";

export const icons = {
  overview: LayoutDashboard, roadmap: Map, sessions: CalendarDays, assignments: ListChecks, progress: ChartNoAxesColumn,
  reports: BookOpenText, members: Users, invites: MailPlus, semesters: CalendarRange, cohorts: GraduationCap,
  applications: FileText, roadmaps: Map, attendance: ClipboardCheck, partners: Handshake, audit: ScrollText,
  myApplications: Files, settings: Settings,
};

export const workspaceNames = {
  member: "Member workspace", leadership: "Leadership workspace", regular: "Member workspace", account: "My account",
};

export type WorkspaceView = keyof typeof workspaceNames;
export type Group = { label: string; links: { label: string; href: string; id: keyof typeof icons }[] };

export function accountLinks(asMember = false): Group["links"] {
  return [
    { label: "Account settings", href: profileHref(asMember), id: "settings" },
    { label: "My applications", href: applicationsHref({ asMember }), id: "myApplications" },
  ];
}

export function workspaceGroups({ cohortId, view, leader }: { cohortId?: string; view: WorkspaceView; leader?: boolean }): Group[] {
  const account = { label: "Account", links: accountLinks(view === "member" && leader) };
  if (view === "account") return [account];
  if (view === "regular") return [
    { label: "", links: [{ label: "Overview", href: "/app", id: "overview" }] },
    account,
  ];
  const overview = cohortId ? `/app?cohort=${cohortId}` : "/app";
  const scope = cohortId ? `?cohort=${cohortId}` : "";
  const reportScope = cohortId ? `?cohortId=${cohortId}` : "";
  const learning: Group["links"] = [
    { label: "Overview", href: overview, id: "overview" },
    ...cohortId ? [
      { label: "Roadmap", href: `/app/cohorts/${cohortId}/roadmap`, id: "roadmap" },
      { label: "Sessions", href: `/app/cohorts/${cohortId}/sessions`, id: "sessions" },
      { label: "Assignments", href: `/app/cohorts/${cohortId}/assignments`, id: "assignments" },
      { label: "Progress", href: `/app/cohorts/${cohortId}/progress`, id: "progress" },
    ] as const : [],
  ];
  const club: Group["links"] = [
    { label: "Reports", href: "/app/reports", id: "reports" },
    { label: "Members", href: "/app/members", id: "members" },
  ];
  return view === "leadership" ? [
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
    account,
  ] : [{ label: "Learn", links: learning }, { label: "Club", links: club }, account];
}
