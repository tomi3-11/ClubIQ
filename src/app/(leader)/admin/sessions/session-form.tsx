"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import type { getSession } from "@/server/modules/curriculum/sessions";
import { eatDateTimeInput, eatDateTimeValue } from "@/shared/eat-datetime";
import { ActionError, AdminForm, useAdminAction } from "../actions";

export type SchedulePin = {
  id: string;
  name: string;
  weeks: Array<{
    id: string; weekNumber: number; title: string;
    templates: Array<{ id: string; title: string; description: string; suggestedDurationMinutes?: number | null }>;
  }>;
};
type Session = Awaited<ReturnType<typeof getSession>>;

export function SessionForm({ cohortId, pins = [], selectedPin, session, canReschedule = true }: {
  cohortId: string; pins?: SchedulePin[]; selectedPin?: string; session?: Session; canReschedule?: boolean;
}) {
  const { pending, error, run } = useAdminAction();
  const [pinId, setPinId] = useState(selectedPin ?? (pins.length === 1 ? pins[0].id : ""));
  const [weekId, setWeekId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [title, setTitle] = useState(session?.title ?? "");
  const [description, setDescription] = useState(session?.description ?? "");
  const [validation, setValidation] = useState<string>();
  const pin = pins.find((item) => item.id === pinId);
  const week = pin?.weeks.find((item) => item.id === weekId);
  const template = week?.templates.find((item) => item.id === templateId);
  const locked = !!session && (!canReschedule || session.status !== "PLANNED");

  async function submit(data: FormData) {
    setValidation(undefined);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const startsAt = locked ? session!.startsAt : eatDateTimeValue(value("startsAt"), session?.startsAt);
    const endsAt = locked ? session!.endsAt : eatDateTimeValue(value("endsAt"), session?.endsAt);
    if (!startsAt || !endsAt || Date.parse(startsAt) >= Date.parse(endsAt)) {
      setValidation("The session must end after it starts.");
      return;
    }
    if (!session && (!pin || !week)) {
      setValidation("Choose a pinned roadmap and week.");
      return;
    }
    const path = session ? `/admin/sessions/${session.id}` : `/admin/cohorts/${cohortId}/sessions`;
    const result = await run<{ id: string }>(path, {
      title: title.trim(), description: description.trim(), location: value("location") || null,
      ...(!locked ? { startsAt, endsAt } : {}),
      ...(session ? { version: session.version } : { cohortRoadmapId: pinId, weekId, templateId: templateId || null }),
    }, session ? "PATCH" : "POST");
    if (result) window.location.assign(`/admin/sessions/${result.id}`);
  }

  return (
    <AdminForm pending={pending} button={session ? "Save session" : "Create draft session"} onSubmit={submit}>
      {!session && (
        <div className="grid gap-3">
          <label className="ui-field__label grid min-w-0 gap-1">Pinned roadmap
            <select className="ui-control min-w-0" value={pinId} required onChange={(event) => {
              setPinId(event.currentTarget.value);
              setWeekId("");
              setTemplateId("");
            }}>
              <option value="">Select a pinned roadmap</option>
              {pins.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="ui-field__label grid min-w-0 gap-1">Week
            <select className="ui-control min-w-0" value={weekId} required disabled={!pin} onChange={(event) => {
              setWeekId(event.currentTarget.value);
              setTemplateId("");
            }}>
              <option value="">Select a week</option>
              {pin?.weeks.map((item) => <option key={item.id} value={item.id}>Week {item.weekNumber} · {item.title}</option>)}
            </select>
          </label>
          <label className="ui-field__label grid min-w-0 gap-1">Session template
            <select className="ui-control min-w-0" value={templateId} disabled={!week} onChange={(event) => {
              const id = event.currentTarget.value;
              const chosen = week?.templates.find((item) => item.id === id);
              setTemplateId(id);
              if (chosen) {
                if (!title || title === template?.title) setTitle(chosen.title);
                if (!description || description === template?.description) setDescription(chosen.description);
              }
            }}>
              <option value="">Extra session (no template)</option>
              {week?.templates.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          {template && <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => { setTitle(template.title); setDescription(template.description); }}>Use template text</Button>
            {template.suggestedDurationMinutes && <p className="text-sm text-muted">Suggested duration {template.suggestedDurationMinutes} minutes</p>}
          </div>}
        </div>
      )}
      <TextField label="Session title" required maxLength={120} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
      <TextArea label="Description" rows={4} required maxLength={4000} value={description}
        onChange={(event) => setDescription(event.currentTarget.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Starts (EAT)" name="startsAt" type="datetime-local" step={1} required readOnly={locked}
          defaultValue={session ? eatDateTimeInput(session.startsAt) : undefined} />
        <TextField label="Ends (EAT)" name="endsAt" type="datetime-local" step={1} required readOnly={locked}
          defaultValue={session ? eatDateTimeInput(session.endsAt) : undefined} />
      </div>
      <TextField label="Location or HTTPS meeting link (optional)" name="location" maxLength={512}
        defaultValue={session?.location ?? ""} help="Published sessions show this to eligible cohort members." />
      {validation && <p role="alert" className="ui-field__error">{validation}</p>}
      <ActionError error={error} />
    </AdminForm>
  );
}
