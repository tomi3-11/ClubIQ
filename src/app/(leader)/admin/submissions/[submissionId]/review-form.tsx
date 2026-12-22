"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { Revision, Submission } from "@/app/(member)/app/assignments/work-types";
import { submissionLabels } from "@/app/(member)/app/assignments/work-types";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import { apiErrorMessage, apiRequest } from "@/shared/api-request";
import { ActionError, useAdminAction } from "../../actions";

export function ReviewForm({ submission, revision, reviewerId }: { submission: Submission; revision: Revision; reviewerId: string }) {
  const [record, setRecord] = useState(submission);
  const [score, setScore] = useState(submission.finalScore?.toString() ?? "");
  const [feedback, setFeedback] = useState(submission.feedback ?? "");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [checking, setChecking] = useState(false);
  const [refetchError, setRefetchError] = useState("");
  const [compared, setCompared] = useState(false);
  const [notice, setNotice] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const update = useAdminAction();
  const graded = record.status === "GRADED";
  const dirty = score !== (record.finalScore?.toString() ?? "") || feedback !== (record.feedback ?? "") || reason !== "";
  useUnsavedNavigation(dirty, "Leave this page and discard the unsaved review?");
  const canEdit = record.userId !== reviewerId && (graded || record.status === "REVIEW_PENDING");
  const conflict = update.error?.stale && !compared;

  async function refetch() {
    setChecking(true);
    setRefetchError("");
    try {
      setRecord(await apiRequest<Submission>(`/submissions/${record.id}`));
      setCompared(true);
      setNotice("Latest saved review loaded. Compare it with your entries before saving.");
    } catch (error) {
      setRefetchError(apiErrorMessage(error));
    } finally {
      setChecking(false);
    }
  }

  async function save() {
    setCompared(false);
    setNotice("");
    const result = await update.run<Submission>(`/admin/submissions/${record.id}/review`, {
      version: record.version, score: Number(score), feedback, ...(graded ? { overrideReason: reason } : {}),
    }, "POST");
    setConfirm(false);
    if (!result) return;
    setRecord(result);
    setScore(result.finalScore?.toString() ?? "");
    setFeedback(result.feedback ?? "");
    setReason("");
    setNotice("Review saved.");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (graded) setConfirm(true);
    else void save();
  }

  return <div className="grid gap-4">
    <p className="font-semibold">{submissionLabels[record.status]}</p>
    {record.finalScore !== null && <p className="font-semibold">Score {record.finalScore} / {revision.maxScore}</p>}
    {record.feedback && <div className="grid gap-1">
      <p className="font-semibold">Saved feedback</p>
      <p className="whitespace-pre-wrap break-words">{record.feedback}</p>
    </div>}
    {!canEdit && (graded || record.status === "REVIEW_PENDING") && <p>Another leader must review your submission.</p>}
    {canEdit && <form ref={form} className="grid gap-3" onSubmit={submit}>
      <fieldset disabled={update.pending || checking} className="grid min-w-0 gap-3">
        <legend className="font-semibold">{graded ? "Update grade or feedback" : "Grade submission"}</legend>
        <TextField label="Score" type="number" required min={0} max={revision.maxScore} value={score}
          help={`Maximum ${revision.maxScore} points.`} onChange={(event) => setScore(event.currentTarget.value)} />
        <TextArea label="Feedback" required maxLength={4000} value={feedback} rows={5}
          onChange={(event) => setFeedback(event.currentTarget.value)} />
        {graded && <TextArea label="Reason for correction" required maxLength={1000} value={reason} rows={3}
          onChange={(event) => setReason(event.currentTarget.value)} />}
      </fieldset>
      {graded ? <Dialog open={confirm} onOpenChange={(open) => {
        if (!open || form.current?.reportValidity()) setConfirm(open);
      }} title="Update the saved grade?"
        trigger={<Button disabled={conflict || checking || !feedback.trim() || !reason.trim()}>Save review</Button>}
        description={revision.kind === "CODE" ? "This changes the published score or feedback. The original automated result stays available in the evaluation history."
          : "This changes the saved score or feedback. The correction reason is recorded with the review."}
        actions={<Button pending={update.pending} pendingLabel="Saving…" onClick={save}>Confirm correction</Button>} />
        : <Button type="submit" pending={update.pending} pendingLabel="Saving…" disabled={conflict || checking || !feedback.trim()}>Save review</Button>}
    </form>}
    {conflict && <div className="grid gap-2">
      <p role="alert" className="ui-field__error">{update.error?.message} Your entries are still here.</p>
      <Button variant="outline" pending={checking} pendingLabel="Checking…" onClick={refetch}>Compare latest grade</Button>
    </div>}
    {!conflict && !compared && <ActionError error={update.error} />}
    {refetchError && <p role="alert" className="ui-field__error">{refetchError}</p>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}

export function RetryEvaluation({ submission }: { submission: Submission }) {
  const { pending, error, run } = useAdminAction();
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const key = useRef<{ reason: string; value: string } | undefined>(undefined);
  const router = useRouter();

  async function retry() {
    const note = reason.trim();
    if (key.current?.reason !== note) key.current = { reason: note, value: crypto.randomUUID() };
    const result = await run(`/admin/submissions/${submission.id}/retry-evaluation`, {
      version: submission.version, reason: note,
    }, "POST", key.current.value);
    if (result) {
      setOpen(false);
      router.refresh();
    }
  }

  return <Dialog open={open} onOpenChange={setOpen} trigger={<Button variant="outline">Retry evaluation</Button>}
    title="Retry final evaluation?" description="Run the same saved attempt again. This keeps the student’s original submission and attempt number."
    actions={<Button pending={pending} pendingLabel="Queuing…" disabled={!reason.trim() || !!error?.stale} onClick={retry}>Confirm retry</Button>}>
    <TextArea label="Reason" required value={reason} maxLength={1000} rows={3} disabled={pending}
      onChange={(event) => setReason(event.currentTarget.value)} />
    <ActionError error={error} />
  </Dialog>;
}
