import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { idParam, optionalId, readPages } from "@/app/(member)/app/data";
import { ButtonLink } from "@/components/ui/button";
import { listPinned } from "@/server/modules/curriculum/sessions";
import { cohortFor, requireLeaderPage } from "../../../../data";
import { AdminPage, panel } from "../../../../presentation";
import { SessionForm } from "../../../../sessions/session-form";

export const metadata: Metadata = { title: "Schedule session" };

export default async function NewSession({ params, searchParams }: PageProps<"/admin/cohorts/[cohortId]/sessions/new">) {
  const id = idParam((await params).cohortId);
  const root = `/admin/cohorts/${id}`;
  const account = await requireLeaderPage(`${root}/sessions/new`);
  const requested = optionalId((await searchParams).pin);
  const [cohort, pins] = await Promise.all([
    cohortFor(account, id), readPages((filter) => listPinned(account.db, account.access, id, filter, true)),
  ]);
  if (requested && !pins.some((pin) => pin.id === requested)) notFound();
  const open = cohort.lifecycle !== "COMPLETED" && cohort.lifecycle !== "ARCHIVED";
  return (
    <AdminPage current="sessions" cohortId={id} title="Schedule session" crumbs={[{ href: root, text: cohort.name },
      { href: `/admin/sessions?cohort=${id}`, text: "Sessions" }]}>
      <section className={`${panel} max-w-3xl`}>
        {!open ? <p>This cohort is closed to scheduling.</p> : pins.length ? (
          <SessionForm cohortId={id} selectedPin={requested} pins={pins.map((pin) => ({
            id: pin.id, name: `${pin.track.name} · ${pin.revision.title} (revision ${pin.revision.revisionNumber})`,
            weeks: pin.weeks,
          }))} />
        ) : <><p>Pin a published roadmap before scheduling a session.</p>
          <ButtonLink href={`${root}/roadmaps`} className="w-fit">Pin roadmap</ButtonLink></>}
      </section>
    </AdminPage>
  );
}
