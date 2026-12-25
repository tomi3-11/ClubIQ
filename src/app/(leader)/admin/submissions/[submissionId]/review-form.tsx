"use client";

import { Check, PencilLine, Send } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { CodeListing } from "@/app/(member)/app/assignments/code-listing";
import { ManualBadge, Signature } from "@/app/(member)/app/assignments/review-meta";
import { submissionLabels, type Revision, type Submission } from "@/app/(member)/app/assignments/work-types";
import { panel } from "@/app/(member)/app/presentation";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import { apiErrorMessage, apiRequest } from "@/shared/api-request";
import { type LineComment } from "@/shared/contracts/code-review";
import { ActionError, useAdminAction } from "../../actions";

export function ReviewForm({ submission, revision, reviewerId, reviewerName, children }: {
  submission: Submission; revision: Revision; reviewerId: string; reviewerName: string; children?: ReactNode;
}) {
  const code = revision.kind === "CODE";
  const [record, setRecord] = useState(submission);
  const [score, setScore] = useState(submission.finalScore?.toString() ?? "");
  const [feedback, setFeedback] = useState(submission.feedback ?? "");
  const [comments, setComments] = useState<LineComment[]>(submission.reviews[0]?.lineComments ?? []);
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState(!code || submission.status !== "GRADED");
  const [confirm, setConfirm] = useState(false);
  const [checking, setChecking] = useState(false);
  const [refetchError, setRefetchError] = useState("");
  const [compared, setCompared] = useState(false);
  const [notice, setNotice] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const update = useAdminAction();
  const graded = record.status === "GRADED";
  const latest = record.reviews[0];
  const dirty = score !== (record.finalScore?.toString() ?? "") || feedback !== (record.feedback ?? "") || reason !== "" ||
    JSON.stringify(comments) !== JSON.stringify(latest?.lineComments ?? []);
  useUnsavedNavigation(dirty, "Leave this page and discard the unsaved review?");
  const self = record.userId === reviewerId;
  const canEdit = !self && !!record.submittedAt && (code || graded || record.status === "REVIEW_PENDING");
  const conflict = update.error?.stale && !compared;
  const busy = update.pending || checking;
  const empty = comments.find(item => !item.comment.trim());
  const disabled = conflict || busy || !!empty || (!feedback.trim() && !comments.length) || (graded && !reason.trim());

  function reset(saved: Submission) {
    setScore(saved.finalScore?.toString() ?? "");
    setFeedback(saved.feedback ?? "");
    setComments(saved.reviews[0]?.lineComments ?? []);
    setReason("");
    setEditing(!code);
    setNotice("");
    setCompared(false);
    setRefetchError("");
  }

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
    if (disabled) return;
    setCompared(false);
    setNotice("");
    const result = await update.run<Submission>(`/admin/submissions/${record.id}/review`, {
      version: record.version, score: Number(score), feedback, ...(code ? { lineComments: comments } : {}),
      ...(graded ? { overrideReason: reason } : {}),
    }, "POST");
    setConfirm(false);
    if (!result) return;
    setRecord(result);
    reset(result);
    setNotice(code ? "Review published. The student can now see your feedback." : "Review saved.");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (graded) setConfirm(true);
    else void save();
  }

  const review = <div className="grid min-w-0 gap-4">
    {code ? <ManualBadge /> : <p className="font-semibold">{submissionLabels[record.status]}</p>}
    {code && latest && <Signature review={latest} />}
    {record.finalScore !== null && <p className="font-semibold">Score {record.finalScore} / {revision.maxScore}</p>}
    {record.feedback && <div className="grid gap-1">
      <p className="font-semibold">{code ? "Extra notes" : "Saved feedback"}</p>
      <p className="whitespace-pre-wrap break-words">{record.feedback}</p>
    </div>}
    {code && compared && !!latest?.lineComments.length && <div className="grid gap-2">
      <p className="font-semibold">Latest published comments</p>
      {latest.lineComments.map(item => <p key={item.line} className="whitespace-pre-wrap text-sm">
        <strong>Line {item.line}</strong> · {item.comment}
      </p>)}
    </div>}
    {self && <p>Another leader must review your submission.</p>}
    {canEdit && !editing && <Button variant="outline" onClick={() => { setNotice(""); setEditing(true); }}>
      <PencilLine size={16} aria-hidden />Edit review
    </Button>}
    {canEdit && editing && <form ref={form} className="grid min-w-0 gap-3" onSubmit={submit}>
      {code && <p className="text-sm text-muted">Your score and feedback will be signed by <strong>{reviewerName}</strong> and dated when you publish.</p>}
      <fieldset disabled={busy} className="m-0 grid min-w-0 gap-4 border-0 p-0">
        <legend className={code ? "sr-only" : "font-semibold"}>{graded ? "Update grade or feedback" : "Grade submission"}</legend>
        <TextField label="Score" type="number" required min={0} max={revision.maxScore} value={score}
          help={`Maximum ${revision.maxScore} points.`} onChange={event => setScore(event.currentTarget.value)} />
        <TextArea label={code ? "Extra notes" : "Feedback"} required={!code || !comments.length} maxLength={4000}
          help={code ? "Leave a line comment, extra notes or both." : undefined}
          placeholder={code ? "What worked well? What could the student improve?" : undefined}
          value={feedback} rows={5} onChange={event => setFeedback(event.currentTarget.value)} />
        {graded && <TextArea label="Reason for correction" required maxLength={1000} value={reason} rows={3}
          help="This reason stays private."
          onChange={event => setReason(event.currentTarget.value)} />}
      </fieldset>
      {empty && <p className="text-sm text-warning" role="status">Finish or remove the comment on line {empty.line}.</p>}
      {graded ? <Dialog open={confirm} onOpenChange={open => {
        if (!open || form.current?.reportValidity()) setConfirm(open);
      }} title="Update the saved grade?"
        trigger={<Button disabled={disabled}>{code ? "Publish correction" : "Save review"}</Button>}
        description={code ? "The student will see the corrected evaluation. Earlier feedback stays in review history."
          : "This changes the saved score or feedback. The correction reason is recorded with the review."}
        actions={<Button pending={update.pending} pendingLabel="Saving…" onClick={save}>Confirm correction</Button>} />
        : <Button type="submit" pending={update.pending} pendingLabel="Saving…" disabled={disabled}>
          {code ? <><Send size={16} aria-hidden />Publish review</> : "Save review"}
        </Button>}
      {graded && code && <Button variant="ghost" disabled={busy} onClick={() => reset(record)}>Cancel edits</Button>}
    </form>}
    {editing && conflict && <div className="grid gap-2">
      <p role="alert" className="ui-field__error">{update.error?.message} Your entries are still here.</p>
      <Button variant="outline" pending={checking} pendingLabel="Checking…" onClick={refetch}>Compare latest grade</Button>
    </div>}
    {editing && !conflict && !compared && <ActionError error={update.error} />}
    {refetchError && <p role="alert" className="ui-field__error">{refetchError}</p>}
    {notice && <p className="flex items-start gap-2 text-sm font-semibold text-success" role="status">
      <Check className="mt-1 shrink-0" size={16} aria-hidden />{notice}
    </p>}
  </div>;

  if (!code) return review;
  return <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(20rem,1fr)]">
    <div className="grid min-w-0 gap-4">
      <section className={panel}>
        <h2>Submitted code</h2>
        {canEdit && editing && <p className="text-sm text-muted">Select + beside a line to leave a comment.
          Your comments stay private until you publish the review.</p>}
        <CodeListing submission={record} comments={comments} disabled={busy}
          onChange={canEdit && editing ? setComments : undefined} />
      </section>
      {children}
    </div>
    <section className={panel}>
      <h2>{editing && canEdit ? "Your evaluation" : "Evaluation"}</h2>
      {review}
    </section>
  </div>;
}
