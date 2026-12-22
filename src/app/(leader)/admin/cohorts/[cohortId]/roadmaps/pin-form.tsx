"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import type { rolloutRevisions } from "@/server/modules/curriculum/roadmaps";
import { ActionError, useAdminAction } from "../../../actions";

type Candidate = Awaited<ReturnType<typeof rolloutRevisions>>[number];

export function PinForm({ cohortId, revisions, existing }: {
  cohortId: string; revisions: Candidate[]; existing: { trackId: string; revisionId: string }[];
}) {
  const [track, setTrack] = useState("");
  const [selected, setSelected] = useState("");
  const { pending, error, run } = useAdminAction();
  const tracks = [...new Map(revisions.map((item) => [item.track.id, item.track])).values()];
  const options = revisions.filter((item) => item.track.id === track);
  const revision = options.find((item) => item.id === selected);
  const replacing = existing.some((item) => item.trackId === track);

  return (
    <div className="grid gap-3">
      <label className="ui-field__label grid gap-1">Track
        <select className="ui-control" value={track} onChange={(event) => { setTrack(event.currentTarget.value); setSelected(""); }}>
          <option value="">Select a track</option>
          {tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="ui-field__label grid gap-1">Published revision
        <select className="ui-control" value={selected} disabled={!track} onChange={(event) => setSelected(event.currentTarget.value)}>
          <option value="">Select a published revision</option>
          {options.map((item) => <option key={item.id} value={item.id}>
            {item.title} · {item.roadmapSlug} · revision {item.revisionNumber}
          </option>)}
        </select>
      </label>
      <div>
        <Dialog trigger={<Button disabled={!revision}>{replacing ? "Replace pinned revision" : "Pin revision"}</Button>}
          title={replacing ? "Replace pinned revision?" : "Pin roadmap revision?"}
          description={revision ? `Use ${revision.title}, revision ${revision.revisionNumber}, for this cohort’s ${revision.track.name} track. Create the actual sessions from the cohort schedule.`
            : "Choose a track and a published revision."}
          actions={<Button pending={pending} pendingLabel="Saving…" disabled={!revision} onClick={async () => {
            const result = await run(`/admin/cohorts/${cohortId}/roadmaps`, { revisionId: selected }, "POST");
            if (result) window.location.reload();
          }}>{replacing ? "Confirm replacement" : "Confirm pin"}</Button>}>
          <ActionError error={error} />
        </Dialog>
      </div>
    </div>
  );
}
