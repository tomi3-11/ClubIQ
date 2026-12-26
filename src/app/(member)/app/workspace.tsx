import { ChevronRight } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { memberEnrolments, type Enrolment, type MemberAccount } from "./data";
import { WorkspaceNavigation, type NavigationProps } from "./workspace-navigation";
import styles from "./workspace.module.css";

export async function WorkspaceShell({ navigation, title, crumbs, action, context, children }: {
  navigation: NavigationProps; title: string; crumbs?: { href: string; text: string }[];
  action?: ReactNode; context?: ReactNode; children: ReactNode;
}) {
  const compact = (await cookies()).get("clubiq-sidebar")?.value === "compact";
  return (
    <div className={styles.shell}>
      <WorkspaceNavigation {...navigation} initialCompact={compact} />
      <main id="workspace-content" tabIndex={-1} className={styles.main}>
        <header className="grid gap-2">
          {!!crumbs?.length && <nav aria-label="Breadcrumb" className={styles.crumbs}>
            {crumbs.map(item => <span key={item.href}>
              <Link href={item.href}>{item.text}</Link><ChevronRight size={15} aria-hidden="true" />
            </span>)}
          </nav>}
          <div className={styles.pageHeader}>
            <div className={styles.title}>
              <h1>{title}</h1>
              {context}
            </div>
            {action}
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

export async function Workspace({ account, cohort, current, title, action, context, crumbs, children }: {
  account: MemberAccount;
  cohort?: Enrolment;
  current: string;
  title: string;
  action?: ReactNode;
  context?: ReactNode;
  crumbs?: { href: string; text: string }[];
  children: ReactNode;
}) {
  const enrolments = await memberEnrolments(account);
  const selected = cohort ?? enrolments.find((item) => item.status === "ACTIVE") ?? enrolments[0];
  return (
    <WorkspaceShell title={title} action={action} context={context} crumbs={crumbs} navigation={{
      current, view: "member", displayName: account.me.user.displayName, cohortId: selected?.cohort.id,
      leader: account.me.membership.role === "LEADER",
      cohorts: enrolments.map(({ cohort, status }) => ({
        id: cohort.id, name: cohort.name, detail: status === "COMPLETED" ? "Completed · Read only" : undefined,
      })),
    }}>
      {children}
    </WorkspaceShell>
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
