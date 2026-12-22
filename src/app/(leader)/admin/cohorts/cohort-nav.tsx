import Link from "next/link";

export function CohortNav({ id, current }: { id: string; current: "Overview" | "Enrolments" | "Progress" | "Roadmaps" | "Sessions" | "Assignments" }) {
  const root = `/admin/cohorts/${id}`;
  const links = [
    ["Overview", root],
    ["Enrolments", `${root}/enrolments`],
    ["Progress", `${root}/progress`],
    ["Roadmaps", `${root}/roadmaps`],
    ["Sessions", `/admin/sessions?cohort=${id}`],
    ["Assignments", `/admin/assignments?cohort=${id}`],
    ["Applications", `/admin/applications?cohort=${id}`],
  ];
  return (
    <nav aria-label="Cohort workspace" className="flex flex-wrap gap-2">
      {links.map(([label, href]) => <Link key={href} className={`ui-button ui-button--${label === current ? "primary" : "outline"}`}
        href={href} aria-current={label === current ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}
