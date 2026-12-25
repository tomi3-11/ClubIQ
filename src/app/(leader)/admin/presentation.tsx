import type { ReactNode } from "react";
import { WorkspaceShell } from "@/app/(member)/app/workspace";
import { requireAccount } from "@/app/(public)/account/session";
import { cohortsFor, requireLeaderPage, semestersFor } from "./data";
import { Button, ButtonLink } from "@/components/ui/button";

export { panel } from "@/app/(member)/app/presentation";
export { PageLinks } from "@/app/(member)/app/workspace";

export async function AdminPage({ current, cohortId, title, crumbs, action, children }: {
  current: string; cohortId?: string; title: string; crumbs?: { href: string; text: string }[]; action?: ReactNode; children: ReactNode;
}) {
  const account = cohortId ? await requireLeaderPage("/admin") : await requireAccount("/admin");
  const [cohorts, semesters] = cohortId ? await Promise.all([cohortsFor(account), semestersFor(account)]) : [[], []];
  const terms = new Map(semesters.map(term => [term.id, term.name]));
  return (
    <WorkspaceShell title={title} crumbs={crumbs} action={action} navigation={{
      current, admin: true, cohortId, displayName: account.me.user.displayName,
      cohorts: cohorts.map(({ id, name, semesterId }) => ({ id, name, detail: terms.get(semesterId) })),
    }}>
      {children}
    </WorkspaceShell>
  );
}

export const adminDates = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeZone: "Africa/Nairobi" });

export function AdminDate({ value }: { value: string }) {
  return <time dateTime={value}>{adminDates.format(new Date(value))}</time>;
}

export function StateLabel({ value }: { value: string }) {
  return <span className="inline-flex w-fit rounded-full bg-sage px-3 py-1 text-sm font-semibold text-primary">
    {value.slice(0, 1)}{value.slice(1).toLowerCase().replaceAll("_", " ")}
  </span>;
}

export function AdminFilters({ path, children, reset }: { path: string; children: ReactNode; reset?: string }) {
  return (
    <form action={path} method="get" aria-label="Filters" className="flex flex-wrap items-end gap-3 rounded-xl bg-sage p-4">
      {children}
      <Button type="submit">Apply filters</Button>
      <ButtonLink href={reset ?? path} variant="ghost">Reset filters</ButtonLink>
    </form>
  );
}

export function FilterSelect({ name, label, value, options, all = "All", required }: {
  name: string; label: string; value?: string; options: Array<string | { value: string; label: string }>;
  all?: string; required?: boolean;
}) {
  return (
    <label className="ui-field__label grid min-w-0 max-w-full gap-1">
      {label}
      <select name={name} className="ui-control min-w-0" defaultValue={value ?? ""} required={required}>
        <option value="">{all}</option>
        {options.map((item) => typeof item === "string"
          ? <option key={item} value={item}>{item.slice(0, 1)}{item.slice(1).toLowerCase().replaceAll("_", " ")}</option>
          : <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
    </label>
  );
}
