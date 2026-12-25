import {
  BookOpenText, CalendarDays, CalendarRange, ChartNoAxesColumn, ClipboardCheck, FileText, GraduationCap,
  Handshake, LayoutDashboard, ListChecks, MailPlus, Map, ScrollText, Users,
} from "lucide-react";

export const icons = {
  overview: LayoutDashboard, roadmap: Map, sessions: CalendarDays, assignments: ListChecks, progress: ChartNoAxesColumn,
  reports: BookOpenText, members: Users, invites: MailPlus, semesters: CalendarRange, cohorts: GraduationCap,
  applications: FileText, roadmaps: Map, attendance: ClipboardCheck, partners: Handshake, audit: ScrollText,
};

export type Group = { label: string; links: { label: string; href: string; id: keyof typeof icons }[] };

export function workspaceGroups({ cohortId, admin }: { cohortId?: string; admin?: boolean }): Group[] {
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
  return admin ? [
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
}
