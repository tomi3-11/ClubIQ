import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { memberEnrolments, type Enrolment, type MemberAccount } from "./data";
import { WorkspaceNavigation } from "./workspace-navigation";
import { WorkspaceAccount } from "./workspace-account";

export async function Workspace({ account, cohort, current, title, children }: {
  account: MemberAccount;
  cohort?: Enrolment;
  current: string;
  title: string;
  children: ReactNode;
}) {
  const enrolments = await memberEnrolments(account);
  const selected = cohort ?? enrolments.find((item) => item.status === "ACTIVE") ?? enrolments[0];
  return (
    <div className="mx-auto grid min-h-svh max-w-(--workspace-width) grid-cols-1 lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <WorkspaceNavigation current={current} cohortId={selected?.cohort.id} leader={account.me.membership?.role === "LEADER"} cohorts={enrolments.map(({ cohort, status }) => ({
        id: cohort.id, name: cohort.name, completed: status === "COMPLETED",
      }))} />
      <main id="workspace-content" tabIndex={-1} className="grid min-w-0 grid-cols-1 content-start gap-6 px-4 py-8 sm:px-6 lg:py-10 xl:px-8">
        <header className="flex items-start justify-between gap-4">
          <div className="grid min-w-0 gap-2">
            {cohort && (
              <p className="text-sm font-semibold text-primary">
                <Link href={`/app?cohort=${cohort.cohort.id}`}>{cohort.cohort.name}</Link>
                {cohort.status === "COMPLETED" && " · Completed enrolment"}
              </p>
            )}
            <h1 className="break-words">{title}</h1>
          </div>
          <WorkspaceAccount leader={account.me.membership?.role === "LEADER"} className="hidden lg:block" />
        </header>
        {children}
      </main>
    </div>
  );
}

export function PageLinks({ path, search, nextCursor, label = "Result pages", cursorParam = "cursor" }: {
  path: string;
  search: Record<string, string | undefined>;
  nextCursor: string | null;
  label?: string;
  cursorParam?: string;
}) {
  const { [cursorParam]: cursor, ...filters } = search;
  if (!cursor && !nextCursor) return null;
  function url(pagination?: string) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, [cursorParam]: pagination })) {
      if (value) query.set(key, value);
    }
    return query.size ? `${path}?${query}` : path;
  }
  return (
    <nav aria-label={label} className="flex flex-wrap gap-3">
      {cursor && <ButtonLink href={url()} variant="ghost">First page</ButtonLink>}
      {nextCursor && <ButtonLink href={url(nextCursor)} variant="outline">Next page</ButtonLink>}
    </nav>
  );
}

export { panel } from "./presentation";
