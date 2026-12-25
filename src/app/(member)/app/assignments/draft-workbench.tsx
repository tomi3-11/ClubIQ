"use client";

import * as Tabs from "@radix-ui/react-tabs";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { panel } from "../presentation";
import { WorkspaceTime } from "../learning";
import { AssignmentContent } from "./assignment-content";
import { DraftAttachments } from "./attachments";
import { CodeEditor } from "./code-editor";
import { EvaluationHistory } from "./evaluation-results";
import { ManualEvaluation } from "./manual-evaluation";
import { textBytes, useDraft } from "./use-draft";
import { deliverableLabels, languageLabels, type DraftFile, type Evaluation, type EvaluationEntry, type Language, type Revision, type Submission } from "./work-types";
import { ApiRequestError, apiErrorMessage, apiRequest } from "@/shared/api-request";

const desktopQuery = "(min-width: 80rem)";
const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const wide = () => window.matchMedia(desktopQuery).matches;
const mobile = () => false;

export function DraftWorkbench({ submission, revision, initialFiles, initialEvaluation, evaluations, uploads, previous, due, allowLate, remaining }: {
  submission: Submission; revision: Revision; initialFiles: DraftFile[]; initialEvaluation?: Evaluation; evaluations: EvaluationEntry[];
  uploads: boolean; previous?: Submission; due: string | null; allowLate: boolean; remaining: number | null;
}) {
  const draft = useDraft(submission, revision);
  const desktop = useSyncExternalStore(subscribe, wide, mobile);
  const [tab, setTab] = useState("code");
  const [split, setSplit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const [lost, setLost] = useState(false);
  const [readyIds, setReadyIds] = useState(initialFiles.filter((file) => file.state === "READY").map((file) => file.id));
  const lock = useRef(false);
  const versionKey = useRef<{ version: number; key: string } | null>(null);
  const perLanguage = useRef<Partial<Record<Language, string>>>({});

  const code = revision.kind === "CODE";
  const disabled = submitting || draft.conflict;
  const need = (kind: Revision["requiredDeliverables"][number]) => revision.requiredDeliverables.includes(kind);
  const path = `/submissions/${submission.id}`;

  function switchLanguage(language: Language) {
    const previous = draft.values.language;
    if (previous === language || disabled) return;
    if (previous && draft.dirty && draft.values.sourceCode &&
      !window.confirm("Switch languages? Your current source will stay in this tab until you return to this language or leave.")) return;
    if (previous) perLanguage.current[previous] = draft.values.sourceCode;
    draft.change({ language, sourceCode: perLanguage.current[language] ?? revision.starterSources[language] ?? "" });
  }

  async function finalize() {
    if (lock.current || disabled) return;
    setError(undefined);
    const { language, sourceCode, writtenResponse, repositoryUrl, fileIds } = draft.values;
    const initialLanguage = language ?? revision.allowedLanguages[0];
    if (code && (!initialLanguage || !sourceCode.trim())) {
      setError("Choose a language and enter source code.");
      return;
    }
    if ((need("text") && !writtenResponse.trim()) || (need("repository") && !repositoryUrl.trim()) ||
        (need("pdf") && (!fileIds.length || fileIds.some((id) => !readyIds.includes(id))))) {
      setError("Complete all required deliverables and attach a ready PDF if required.");
      return;
    }
    lock.current = true;
    setSubmitting(true);
    try {
      if (code && !language && initialLanguage) draft.change({ language: initialLanguage });
      const version = await draft.save();
      if (versionKey.current?.version !== version) versionKey.current = { version, key: crypto.randomUUID() };
      await apiRequest<Submission>(`${path}/finalize`, {
        method: "POST", body: { version }, key: versionKey.current.key,
      });
      window.location.assign(`/app/submissions/${submission.id}`);
    } catch (error) {
      if (error instanceof ApiRequestError && [401, 403, 404].includes(error.status)) setLost(true);
      setError(apiErrorMessage(error));
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  }

  if (lost || draft.accessLost) {
    return <section className={panel}><p role="alert">This draft is unavailable to your account.</p>
      <Link href="/app" className="w-fit underline">Back to overview</Link></section>;
  }

  const draftControls = (
    <div className="grid gap-3 border-b border-border pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <p role="status" className="mr-auto text-sm font-semibold">
          {draft.saving ? "Saving…" : draft.error ? "Save failed" : draft.dirty ? "Unsaved changes" : "Saved"}
        </p>
        <Button variant="outline" pending={draft.saving} disabled={disabled || !draft.dirty}
          onClick={() => { void draft.save().catch(() => undefined); }}>Save draft</Button>
        <Dialog trigger={<Button disabled={disabled}>{code ? "Submit for review" : "Finalize submission"}</Button>}
          title="Submit this attempt?" description={code
            ? "A club leader will review your code manually. You can’t change this attempt after submitting."
            : "ClubIQ saves your current draft and submits an immutable attempt."}
          actions={<Button pending={submitting} pendingLabel="Submitting…"
            onClick={finalize}>Confirm submission</Button>}>
          <div className="grid gap-2">
            <p>Required: {revision.requiredDeliverables.map((item) => deliverableLabels[item]).join(", ")}.</p>
            {need("pdf") && <p>{draft.values.fileIds.length} PDF attachments selected.</p>}
            {due && <p>Deadline <WorkspaceTime value={due} />. {allowLate ? "Late submissions are allowed." : "Submissions close at the deadline."}</p>}
            {remaining !== null && <p>Attempts remaining before this submission: {remaining}.</p>}
            {error && <p role="alert" className="ui-field__error">{error}</p>}
          </div>
        </Dialog>
      </div>
      {draft.error && <p role="alert" className="ui-field__error">{draft.error}</p>}
      {draft.conflict && <Button variant="outline" className="w-fit" onClick={() => window.location.reload()}>Reload saved draft</Button>}
      {error && !submitting && <p role="alert" className="ui-field__error">{error}</p>}
    </div>
  );

  if (!code) {
    return (
      <>
        {draftControls}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <article className={panel}><AssignmentContent revision={revision} /></article>
          <section className={panel} aria-label="Submission draft">
            {need("text") && <TextArea label="Written response" help={`${textBytes(draft.values.writtenResponse)} of 32,768 bytes`}
              value={draft.values.writtenResponse} rows={11} disabled={disabled} onChange={(event) => draft.change({ writtenResponse: event.currentTarget.value })} />}
            {need("repository") && <TextField label="Repository URL" type="url" placeholder="https://" maxLength={1024}
              value={draft.values.repositoryUrl} disabled={disabled} onChange={(event) => draft.change({ repositoryUrl: event.currentTarget.value })} />}
            {need("pdf") && <DraftAttachments initial={initialFiles} selected={draft.values.fileIds} saved={draft.saved.fileIds}
              onSelect={(fileIds) => draft.change({ fileIds })} onAvailability={setReadyIds} submissionId={submission.id}
              uploads={uploads} disabled={disabled} />}
          </section>
        </div>
      </>
    );
  }

  const editing = (
    <section className={panel} aria-label="Code editor">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="ui-field__label">Language
          <select className="ui-control mt-1" value={draft.values.language ?? revision.allowedLanguages[0]}
            onChange={(event) => switchLanguage(event.currentTarget.value as Language)} disabled={disabled}>
            {revision.allowedLanguages.map((item) => <option key={item} value={item}>{languageLabels[item]}</option>)}
          </select>
        </label>
        <p className="text-sm text-muted">{textBytes(draft.values.sourceCode)} of 65,536 bytes</p>
      </div>
      <CodeEditor language={draft.values.language ?? revision.allowedLanguages[0]} value={draft.values.sourceCode}
        onChange={(sourceCode) => draft.change({ sourceCode })} readOnly={disabled} />
    </section>
  );
  const output = (
    <>
      <ManualEvaluation key={previous?.id ?? submission.id} submission={previous ?? submission}
        maxScore={revision.maxScore} previous={!!previous} />
      {evaluations.length > 0 && <section className={panel}>
        <h2>Results</h2>
        <p className="text-sm text-muted">Previous practice runs. Automated evaluation is off.</p>
        <EvaluationHistory initial={initialEvaluation} entries={evaluations} canAdvance={false} />
      </section>}
    </>
  );
  const instructions = <article className={panel}><AssignmentContent revision={revision} /></article>;

  return (
    <>
      {draftControls}
      {desktop ? (
        <>
          <Button variant="ghost" className="w-fit" aria-pressed={split} onClick={() => setSplit(!split)}>Wider code pane</Button>
          <div className={`grid items-start gap-4 ${split ? "grid-cols-[minmax(17rem,1fr)_minmax(0,2fr)]" : "grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)]"}`}>
            {instructions}<div className="grid min-w-0 gap-4">{editing}{output}</div>
          </div>
        </>
      ) : (
        <Tabs.Root value={tab} onValueChange={setTab} activationMode="manual" className="min-w-0">
          <Tabs.List aria-label="Coding workspace" className="ui-tabs__list">
            <Tabs.Trigger value="problem" className="ui-tab">Problem</Tabs.Trigger>
            <Tabs.Trigger value="code" className="ui-tab">Code</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="problem" className="ui-tabs__panel">{instructions}</Tabs.Content>
          <Tabs.Content value="code" className="ui-tabs__panel grid min-w-0 gap-4">{editing}{output}</Tabs.Content>
        </Tabs.Root>
      )}
    </>
  );
}
