"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useState, type FormEvent } from "react";
import { AssignmentContent } from "@/app/(member)/app/assignments/assignment-content";
import { deliverableLabels, kindLabels, languageLabels, type Language, type Revision } from "@/app/(member)/app/assignments/work-types";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select, TextArea, TextField } from "@/components/ui/fields";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import { ActionError, ConfirmMutation, useAdminAction } from "../actions";
import { panel } from "@/app/(member)/app/presentation";
import { EditorToolbar } from "../reports/editor-toolbar";
import { reportDocument, reportHasContent } from "../reports/report-document";
import { textExtensions } from "../reports/report-editor-extensions";

type Criterion = NonNullable<Revision["rubricJson"]>["criteria"][number];
const languages = Object.keys(languageLabels) as Language[];
const bytes = (value: string) => new TextEncoder().encode(value).length;

export function AssignmentEditor({ initial, assignmentPath, hasFinalAttempts }: {
  initial: Revision; assignmentPath: string; hasFinalAttempts: boolean;
}) {
  const [saved, setSaved] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState(initial.kind);
  const [instructions, setInstructions] = useState(initial.instructionsJson);
  const [score, setScore] = useState(String(initial.maxScore));
  const [allowed, setAllowed] = useState(initial.allowedLanguages);
  const [starters, setStarters] = useState(initial.starterSources);
  const [deliverables, setDeliverables] = useState(initial.requiredDeliverables.filter((item) => item !== "code"));
  const [rubric, setRubric] = useState(() => (initial.rubricJson?.criteria ?? []).map((row, key) => ({ ...row, key, points: row.maxPoints?.toString() ?? "" })));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { pending, error: actionError, run } = useAdminAction();
  const editor = useEditor({
    immediatelyRender: false, extensions: textExtensions, content: initial.instructionsJson,
    editorProps: { attributes: { class: "min-h-44 min-w-0 break-words p-4 focus-visible:outline-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-sage [&_pre]:p-3", role: "textbox",
      "aria-label": "Assignment instructions", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => setInstructions(reportDocument(editor.getJSON())),
  });
  useEffect(() => {
    editor?.setEditable(!pending, false);
  }, [editor, pending]);

  const criteria: Criterion[] = rubric.map(({ title, description, points }) => ({
    title, description, ...(points ? { maxPoints: Number(points) } : {}),
  }));
  const written = deliverables.filter((item) => kind === "PROJECT" || item !== "repository");
  const draft: Revision = {
    ...saved, title, kind, maxScore: Number(score), instructionsJson: instructions,
    allowedLanguages: kind === "CODE" ? allowed : [],
    starterSources: kind === "CODE" ? Object.fromEntries(allowed.flatMap((language) =>
      starters[language] === undefined ? [] : [[language, starters[language]]])) : {},
    requiredDeliverables: kind === "CODE" ? ["code"] : written,
    rubricJson: criteria.length ? { criteria } : null,
    publicExamples: kind === "CODE" ? initial.publicExamples : [],
  };
  const savedCriteria = saved.rubricJson?.criteria ?? [];
  const dirty = draft.title !== saved.title || draft.kind !== saved.kind || draft.maxScore !== saved.maxScore ||
    draft.allowedLanguages.join() !== saved.allowedLanguages.join() ||
    draft.requiredDeliverables.join() !== saved.requiredDeliverables.join() ||
    languages.some((language) => draft.starterSources[language] !== saved.starterSources[language]) ||
    JSON.stringify(reportDocument(draft.instructionsJson)) !== JSON.stringify(reportDocument(saved.instructionsJson)) ||
    criteria.length !== savedCriteria.length || criteria.some((item, index) => {
      const old = savedCriteria[index];
      return item.title !== old.title || item.description !== old.description || item.maxPoints !== old.maxPoints;
    });
  useUnsavedNavigation(dirty, "Leave this page and discard unsaved assignment changes?");
  const api = `/admin/assignment-revisions/${initial.id}`;
  const testPage = `${assignmentPath}/revisions/${initial.id}/tests`;
  const publishBlock = hasFinalAttempts ? "Create a new assignment to change instructions or scoring after final submissions."
    : !reportHasContent(saved.instructionsJson) ? "Add instructions before publishing." : "";

  function toggle<T>(items: T[], item: T) {
    return items.includes(item) ? items.filter((value) => value !== item) : [...items, item];
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");
    if (!draft.requiredDeliverables.length || (kind === "CODE" && !allowed.length)) {
      setError(kind === "CODE" ? "Choose at least one allowed language." : "Choose at least one required deliverable.");
      return;
    }
    if (Object.values(draft.starterSources).some((value) => bytes(value) > 65_536 || value.includes("\0"))) {
      setError("Starter source must fit within 64 KiB per language and contain no null characters.");
      return;
    }
    const result = await run<Revision>(api, {
      version: saved.version, title, kind, maxScore: draft.maxScore, instructionsJson: instructions,
      requiredDeliverables: draft.requiredDeliverables, rubricJson: draft.rubricJson,
      allowedLanguages: draft.allowedLanguages, starterSources: draft.starterSources, publicExamples: [],
    }, "PATCH");
    if (!result) return;
    setTitle(result.title);
    setRubric((items) => (result.rubricJson?.criteria ?? []).map((item, index) => ({
      ...item, key: items[index].key, points: item.maxPoints?.toString() ?? "",
    })));
    setSaved({ ...result, publicExamples: draft.publicExamples });
    setNotice("Draft saved.");
  }

  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,.65fr)]">
    <nav aria-label="Revision sections" className="flex flex-wrap gap-3 text-sm xl:col-span-2">
      <a href="#instructions">Instructions</a><a href="#deliverables">Deliverables</a><a href="#rubric">Rubric</a>
      <a href="#student-preview">Preview</a><a href={assignmentPath}>Schedule</a>
    </nav>
    <form className="grid min-w-0 gap-4" onSubmit={save}>
      <section className={panel} id="instructions">
        <h2>Instructions</h2>
        <TextField label="Title" value={title} onChange={(event) => setTitle(event.currentTarget.value)} required maxLength={120} disabled={pending} />
        <div className="min-w-0 rounded-lg border border-border">
          {editor ? <><EditorToolbar editor={editor} disabled={pending} subject="Assignment" /><EditorContent editor={editor} /></>
            : <p className="p-3" role="status">Loading editor…</p>}
        </div>
      </section>
      <section className={panel} id="deliverables">
        <h2>Deliverables and score</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Assignment type" value={kind} disabled={pending}
            onChange={(event) => setKind(event.currentTarget.value as Revision["kind"])}>
            {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <TextField label="Maximum score" type="number" min={1} max={10000} required value={score} disabled={pending}
            onChange={(event) => setScore(event.currentTarget.value)} />
        </div>
        {kind === "CODE" ? <>
          <p className="text-sm text-muted">Manual review only. A leader reads each submission, comments on the code and assigns the score.</p>
          <p>Students submit source code in one of the allowed languages.</p>
          <fieldset disabled={pending} className="grid gap-2"><legend className="font-semibold">Languages</legend>
            {languages.map((language) => <label key={language} className="ui-field__label flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={allowed.includes(language)} onChange={() => setAllowed(toggle(allowed, language))} />
              {languageLabels[language]}
            </label>)}
          </fieldset>
          {allowed.map((language) => <TextArea key={language} label={`${languageLabels[language]} starter source`} rows={6}
            className="font-mono" maxLength={65_536} spellCheck={false} value={starters[language] ?? ""} disabled={pending}
            onChange={(event) => setStarters({ ...starters, [language]: event.currentTarget.value })} />)}
          {saved.kind === "CODE" && <ButtonLink href={testPage} variant="outline">Edit public samples and hidden tests</ButtonLink>}
        </> : <fieldset disabled={pending} className="grid gap-2"><legend className="font-semibold">Required deliverables</legend>
          {(kind === "PROJECT" ? ["text", "pdf", "repository"] as const : ["text", "pdf"] as const).map((item) => (
            <label key={item} className="ui-field__label flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={deliverables.includes(item)} onChange={() => setDeliverables(toggle(deliverables, item))} />
              {deliverableLabels[item]}
            </label>
          ))}
        </fieldset>}
      </section>
      <section className={panel} id="rubric">
        <h2>Rubric</h2>
        {rubric.map((item, index) => {
          function edit(fields: Partial<typeof item>) {
            setRubric(rubric.map((row) => row.key === item.key ? { ...row, ...fields } : row));
          }
          return <fieldset key={item.key} disabled={pending} className="grid min-w-0 gap-3 rounded border border-border p-3">
            <legend className="font-semibold">Criterion {index + 1}</legend>
            <TextField label="Criterion title" required maxLength={120} value={item.title} onChange={(event) => edit({ title: event.currentTarget.value })} />
            <TextArea label="Description" required maxLength={800} rows={3} value={item.description} onChange={(event) => edit({ description: event.currentTarget.value })} />
            <TextField label="Maximum points (optional)" type="number" min={1} max={10000} value={item.points}
              onChange={(event) => edit({ points: event.currentTarget.value })} />
            <Button variant="outline" onClick={() => setRubric(rubric.filter((row) => row.key !== item.key))}>Remove criterion {index + 1}</Button>
          </fieldset>;
        })}
        <Button variant="outline" disabled={pending || rubric.length >= 30}
          onClick={() => setRubric([...rubric, { key: (rubric.at(-1)?.key ?? -1) + 1, title: "", description: "", points: "" }])}>Add criterion</Button>
      </section>
      <div className="grid gap-2">
        {error && <p role="alert" className="ui-field__error">{error}</p>}
        <ActionError error={actionError} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={pending} pendingLabel="Saving…" disabled={!dirty || !!actionError?.stale}>Save draft</Button>
          {!dirty && !publishBlock && <ConfirmMutation label="Publish revision" path={`${api}/publish`}
            body={{ version: saved.version }} nextLocation={assignmentPath}
            description="Release these instructions to eligible students when the schedule permits. Older student drafts may need to be refreshed." />}
        </div>
        <p role="status">{dirty ? "Unsaved changes" : notice}</p>
        {!dirty && publishBlock && <p className="text-sm text-muted">{publishBlock}</p>}
      </div>
    </form>
    <article className={panel} id="student-preview" aria-label="Student preview">
        <p className="text-sm font-semibold text-muted">Student preview</p>
        <h2 className="break-words">{title || "Untitled assignment"}</h2>
        <p>Maximum score · {draft.maxScore} points</p>
        <AssignmentContent revision={draft} headingLevel={3} />
    </article>
  </div>;
}
