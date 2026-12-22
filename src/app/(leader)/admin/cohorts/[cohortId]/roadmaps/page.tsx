import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readPages } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { ButtonLink } from "@/components/ui/button";
import { rolloutRevisions } from "@/server/modules/curriculum/roadmaps";
import { listPinned } from "@/server/modules/curriculum/sessions";
import { cohortFor, requireLeaderPage } from "../../../data";
import { AdminPage, panel } from "../../../presentation";
import { CohortNav } from "../../cohort-nav";
import { PinForm } from "./pin-form";

export const metadata: Metadata = { title: "Cohort roadmaps" };

export default async function CohortRoadmaps({ params }: PageProps<"/admin/cohorts/[cohortId]/roadmaps">) {
  const id = idParam((await params).cohortId);
  const root = `/admin/cohorts/${id}`;
  const account = await requireLeaderPage(`${root}/roadmaps`);
  const [cohort, pins] = await Promise.all([
    cohortFor(account, id), readPages((filter) => listPinned(account.db, account.access, id, filter, true)),
  ]);
  const open = cohort.lifecycle !== "COMPLETED" && cohort.lifecycle !== "ARCHIVED";
  const blocked = new Set(pins.filter((pin) => (pin.sessionCount ?? 0) > 0).map((pin) => pin.track.id));
  const current = new Map(pins.map((pin) => [pin.track.id, pin.revision.id]));
  const revisions = open ? (await rolloutRevisions(account.db, account.access))
    .filter((row) => !blocked.has(row.track.id) && current.get(row.track.id) !== row.id) : [];
  return (
    <AdminPage current="cohorts" cohortId={id} title="Cohort roadmaps" crumbs={[{ href: root, text: cohort.name }]}>
      <CohortNav id={id} current="Roadmaps" />
      {pins.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {pins.map((pin) => <article key={pin.id} className={panel}>
            <p className="text-sm font-semibold text-primary">{pin.track.name}</p>
            <h2>{pin.roadmapId ? <Link href={`/admin/roadmaps/${pin.roadmapId}/revisions/${pin.revision.id}`}>{pin.revision.title}</Link>
              : pin.revision.title}</h2>
            <p className="text-sm">Pinned revision {pin.revision.revisionNumber}{pin.assignedAt && <> · <WorkspaceTime value={pin.assignedAt} /></>}</p>
            <p>{pin.sessionCount ?? 0} scheduled {(pin.sessionCount ?? 0) === 1 ? "session" : "sessions"}</p>
            {!!pin.sessionCount && <p className="text-sm text-muted">Scheduled sessions tie this cohort to the pinned revision.</p>}
            {open && <ButtonLink href={`${root}/sessions/new?pin=${pin.id}`} className="w-fit" variant="outline">Schedule session</ButtonLink>}
          </article>)}
        </div>
      ) : <p className="text-muted">No roadmap revisions have been pinned.</p>}
      {open && <section className={`${panel} max-w-2xl`}>
        <h2>Pin a published revision</h2>
        {revisions.length ? <PinForm cohortId={id} revisions={revisions} existing={pins.map((pin) => ({
          trackId: pin.track.id, revisionId: pin.revision.id,
        }))} /> : <p className="text-muted">No eligible published revisions to pin.</p>}
        <Link href="/admin/roadmaps" className="w-fit underline">Roadmap library</Link>
      </section>}
    </AdminPage>
  );
}
