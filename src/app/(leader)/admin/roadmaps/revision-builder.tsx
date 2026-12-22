"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { RoadmapWeeks } from "@/components/ui/roadmap-weeks";
import { panel } from "@/app/(member)/app/presentation";
import { ActionError, ConfirmMutation, useAdminAction } from "../actions";
import { canPublish, draftError, fromRevision, moveItem, previewWeeks, revisionPayload, type Revision, type Week } from "./revision-draft";
import { WeekEditor } from "./week-editor";

export function RevisionBuilder({ initial }: { initial: Revision }) {
  const [draft, setDraft] = useState(() => fromRevision(initial));
  const [saved, setSaved] = useState(draft);
  const [version, setVersion] = useState(initial.version);
  const [selected, setSelected] = useState(initial.weeks[0]?.id);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string>();
  const [invalid, setInvalid] = useState<string>();
  const dragged = useRef<number | null>(null);
  const { pending, error, run } = useAdminAction();
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const payload = revisionPayload(draft);
  const week = draft.weeks.find((item) => item.id === selected);
  const templates = draft.weeks.reduce((total, item) => total + item.templates.length, 0);
  const publishable = canPublish(payload);
  const path = `/admin/roadmap-revisions/${initial.id}`;

  useEffect(() => {
    if (!dirty) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function confirmLink(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.origin !== window.location.origin || link.pathname === window.location.pathname) return;
      if (!window.confirm("Leave this roadmap with unsaved changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", confirmLink, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", confirmLink, true);
    };
  }, [dirty]);

  async function save() {
    setMessage(undefined);
    const invalid = draftError(payload);
    setInvalid(invalid);
    if (invalid) return;
    const result = await run<Revision>(path, { ...payload, version }, "PATCH");
    if (result) {
      setVersion(result.version);
      setSaved(draft);
      setMessage("Draft saved.");
    }
  }

  function changeWeek(id: string, change: Partial<Week>) {
    setDraft((draft) => ({ ...draft, weeks: draft.weeks.map((item) => item.id === id ? { ...item, ...change } : item) }));
  }

  function moveWeek(from: number, to: number) {
    setDraft((draft) => ({ ...draft, weeks: moveItem(draft.weeks, from, to) }));
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button pending={pending} pendingLabel="Saving draft…" disabled={!dirty} onClick={save}>Save draft</Button>
        <Button variant="outline" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? "Back to editor" : "Preview draft"}</Button>
        {!dirty && publishable && <ConfirmMutation label="Publish revision" path={`${path}/publish`} body={{ version }}
          description={`Publish revision ${initial.revisionNumber} with ${draft.weeks.length} weeks and ${templates} session templates. The public roadmap will use this revision. Existing cohorts keep their pinned revisions.`} />}
        {dirty && <p className="text-sm text-muted">Unsaved changes</p>}
        {!dirty && !publishable && <p className="text-sm text-muted">To publish, add at least one week and one template, with objectives for every week and template.</p>}
      </div>
      {!dirty && message && <p role="status" className="text-sm text-primary">{message}</p>}
      {invalid && <p role="alert" className="ui-field__error">{invalid}</p>}
      <ActionError error={error} />
      {error?.stale && <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(JSON.stringify(payload, null, 2)); setMessage("Draft copied."); }
          catch { setMessage("Clipboard unavailable."); }
        }}>Copy draft text</Button>
        {message && <p role="status">{message}</p>}
      </div>}
      {preview ? (
        <section className={panel} aria-label="Draft preview">
          <h2>Draft preview</h2>
          <p className="font-semibold">{draft.title}</p>
          <p className="whitespace-pre-wrap text-muted">{draft.summary}</p>
          {!!payload.prerequisites.length && <div><h3>Prerequisites</h3><ul className="m-0 list-disc pl-5">
            {payload.prerequisites.map((item, index) => <li key={index}>{item}</li>)}
          </ul></div>}
          {draft.weeks.length ? <RoadmapWeeks weeks={previewWeeks(draft)} showTemplateObjectives /> : <p>No weeks yet.</p>}
        </section>
      ) : (
        <fieldset disabled={pending} className="m-0 grid min-w-0 gap-5 border-0 p-0">
          <section className={panel}>
            <h2>Roadmap details</h2>
            <TextField label="Roadmap title" required maxLength={120} value={draft.title}
              onChange={(event) => { const title = event.currentTarget.value; setDraft((draft) => ({ ...draft, title })); }} />
            <TextArea label="Summary" rows={4} required maxLength={4000} value={draft.summary}
              onChange={(event) => { const summary = event.currentTarget.value; setDraft((draft) => ({ ...draft, summary })); }} />
            <TextArea label="Prerequisites" help="One prerequisite per line" rows={3} value={draft.prerequisites}
              onChange={(event) => { const prerequisites = event.currentTarget.value; setDraft((draft) => ({ ...draft, prerequisites })); }} />
          </section>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)]">
            <section className={panel}>
              <h2>Week outline</h2>
              {!!draft.weeks.length && <label className="ui-field__label grid gap-1 lg:hidden">Select week
                <select className="ui-control" value={selected} onChange={(event) => setSelected(event.currentTarget.value)}>
                  {draft.weeks.map((item, index) => <option key={item.id} value={item.id}>
                    Week {index + 1} · {item.title || "Untitled"}
                  </option>)}
                </select>
              </label>}
              <ol className="m-0 hidden list-none gap-2 p-0 lg:grid">
                {draft.weeks.map((item, index) => (
                  <li key={item.id} className="grid gap-1" onDragOver={(event) => { if (dragged.current !== null) event.preventDefault(); }}
                    onDrop={(event) => {
                      if (dragged.current === null) return;
                      event.preventDefault();
                      moveWeek(dragged.current, index);
                      dragged.current = null;
                    }}>
                    <Button variant={item.id === selected ? "primary" : "outline"} aria-pressed={item.id === selected}
                      className="justify-start text-left"
                      draggable onDragEnd={() => { dragged.current = null; }}
                      onDragStart={(event) => { dragged.current = index; event.dataTransfer.setData("text/plain", String(index)); }}
                      onClick={() => setSelected(item.id)}>Week {index + 1} · {item.title || "Untitled"}</Button>
                  </li>
                ))}
              </ol>
              {draft.weeks.length < 40 && <Button variant="outline" onClick={() => {
                const id = crypto.randomUUID();
                setDraft((draft) => ({ ...draft, weeks: [...draft.weeks, { id, title: "", phase: "", milestone: "", objectives: "", templates: [], resources: [] }] }));
                setSelected(id);
              }}>Add week</Button>}
            </section>
            {week && <section className={panel}>
              <h2>Week {draft.weeks.indexOf(week) + 1}</h2>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={draft.weeks[0] === week}
                  onClick={() => moveWeek(draft.weeks.indexOf(week), draft.weeks.indexOf(week) - 1)}>Move week up</Button>
                <Button variant="outline" disabled={draft.weeks.at(-1) === week}
                  onClick={() => moveWeek(draft.weeks.indexOf(week), draft.weeks.indexOf(week) + 1)}>Move week down</Button>
                <Button variant="ghost" onClick={() => {
                  if (week.templates.length && !window.confirm("Remove this week and its session templates from the draft?")) return;
                  const weeks = draft.weeks.filter((item) => item.id !== week.id);
                  setDraft({ ...draft, weeks });
                  setSelected(weeks[Math.min(draft.weeks.indexOf(week), weeks.length - 1)]?.id);
                }}>Remove week</Button>
              </div>
              <WeekEditor key={week.id} week={week} onChange={(change) => changeWeek(week.id, change)} />
            </section>}
          </div>
        </fieldset>
      )}
    </>
  );
}
