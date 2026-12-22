import type { Metadata } from "next";
import { idParam, readResource } from "@/app/(member)/app/data";
import { SessionTime } from "@/app/(member)/app/learning";
import { getSession } from "@/server/modules/curriculum/sessions";
import { CreateAssignment } from "../../../../assignments/create-assignment";
import { cohortFor, requireLeaderPage } from "../../../../data";
import { AdminPage, panel } from "../../../../presentation";

export const metadata: Metadata = { title: "New assignment" };

export default async function NewAssignmentPage({ params }: PageProps<"/admin/sessions/[sessionId]/assignments/new">) {
  const id = idParam((await params).sessionId);
  const path = `/admin/sessions/${id}`;
  const account = await requireLeaderPage(`${path}/assignments/new`);
  const session = await readResource(getSession(account.db, account.access, id));
  const cohort = await cohortFor(account, session.cohortId);
  return <AdminPage current="assignments" cohortId={session.cohortId} title="New assignment" crumbs={[{ href: path, text: session.title }]}>
    <section className={panel} aria-label="Create assignment">
      <p>{cohort.name} · {session.track.name} · Week {session.week} · <SessionTime session={session} /></p>
      {session.status !== "CANCELLED" && ["ACTIVE", "UPCOMING"].includes(cohort.lifecycle)
        ? <CreateAssignment sessionId={id} /> : <p>This session is closed to new assignments.</p>}
    </section>
  </AdminPage>;
}
