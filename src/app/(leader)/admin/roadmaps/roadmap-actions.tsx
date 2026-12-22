"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import type { listTracks } from "@/server/modules/curriculum/roadmaps";
import { ActionError, AdminForm, useAdminAction } from "../actions";

type Track = Awaited<ReturnType<typeof listTracks>>["data"][number];

export function TrackForm({ track }: { track?: Track }) {
  const { pending, error, run } = useAdminAction();
  const label = track ? "Edit track" : "Create track";
  return (
    <Dialog trigger={<Button variant={track ? "outline" : "primary"}>{label}</Button>}
      title={label} description="Set the track’s name, description, and position in the public catalogue.">
      <AdminForm pending={pending} button={track ? "Save track" : "Create track"} onSubmit={async (data) => {
        const value = (key: string) => String(data.get(key) ?? "").trim();
        const result = await run(track ? `/admin/tracks/${track.id}` : "/admin/tracks", {
          name: value("name"), description: value("description"), sortOrder: Number(value("sortOrder")),
          ...(track ? { version: track.version } : { slug: value("slug") }),
        }, track ? "PATCH" : "POST");
        if (result) window.location.reload();
      }}>
        <TextField label="Track name" name="name" required maxLength={120} defaultValue={track?.name} />
        <TextField label="Slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          readOnly={!!track} defaultValue={track?.slug} />
        <TextArea label="Description" name="description" required maxLength={4000} rows={4} defaultValue={track?.description} />
        <TextField label="Sort order" name="sortOrder" type="number" min={0} max={10000} step={1}
          required defaultValue={track?.sortOrder ?? 0} />
        <ActionError error={error} />
      </AdminForm>
    </Dialog>
  );
}

export function NewRoadmapForm({ tracks }: { tracks: Pick<Track, "id" | "name">[] }) {
  const { pending, error, run } = useAdminAction();
  return (
    <AdminForm pending={pending} button="Create roadmap draft" onSubmit={async (data) => {
      const value = (key: string) => String(data.get(key) ?? "").trim();
      const result = await run<{ id: string; draft: { id: string } }>("/admin/roadmaps", {
        trackId: value("trackId"), slug: value("slug"), title: value("title"), summary: value("summary"),
      }, "POST");
      if (result) window.location.assign(`/admin/roadmaps/${result.id}/revisions/${result.draft.id}`);
    }}>
      <label className="ui-field__label grid gap-1">Track
        <select className="ui-control" name="trackId" required defaultValue="">
          <option value="">Select an active track</option>
          {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
        </select>
      </label>
      <TextField label="Roadmap title" name="title" required maxLength={120} />
      <TextField label="Public slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
      <TextArea label="Summary" name="summary" required maxLength={4000} rows={4} />
      <ActionError error={error} />
    </AdminForm>
  );
}

export function CloneRoadmap({ roadmapId, revisionId }: { roadmapId: string; revisionId?: string }) {
  const { pending, error, run } = useAdminAction();
  const parent = `/admin/roadmaps/${roadmapId}`;
  return (
    <Dialog trigger={<Button>Create draft</Button>} title="Create a draft revision?"
      description="Copy the published curriculum into a new editable revision."
      actions={<Button pending={pending} pendingLabel="Creating draft…" onClick={async () => {
        const result = await run<{ id: string }>(`${parent}/draft`, revisionId ? { revisionId } : {}, "POST");
        if (result) window.location.assign(`${parent}/revisions/${result.id}`);
      }}>Confirm create draft</Button>}>
      <ActionError error={error} />
      {error && <Link href={parent}>View existing revisions</Link>}
    </Dialog>
  );
}
