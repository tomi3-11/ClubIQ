import Link from "next/link";
import type { ReactNode } from "react";
import { WorkspaceNavigation } from "@/app/(member)/app/workspace-navigation";
import { WorkspaceAccount } from "@/app/(member)/app/workspace-account";
import { Button, ButtonLink } from "@/components/ui/button";

export { panel } from "@/app/(member)/app/presentation";
export { PageLinks } from "@/app/(member)/app/workspace";

export function AdminPage({ current, cohortId, title, crumbs, action, children }: {
  current: string; cohortId?: string; title: string; crumbs?: { href: string; text: string }[]; action?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="mx-auto grid min-h-svh max-w-(--workspace-width) grid-cols-1 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <WorkspaceNavigation admin current={current} cohortId={cohortId} cohorts={[]} />
      <main id="workspace-content" tabIndex={-1} className="grid min-w-0 grid-cols-1 content-start gap-6 px-4 py-8 sm:px-6 lg:py-10 xl:px-8">
        <header className="grid gap-2">
          {!!crumbs?.length && <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm">
            {crumbs.map((item) => <Link key={item.href} href={item.href} className="underline">{item.text}</Link>)}
          </nav>}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="min-w-0 break-words">{title}</h1>
            <div className="flex flex-wrap items-start gap-3">
              {action}
              <WorkspaceAccount admin className="hidden lg:block" />
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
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
