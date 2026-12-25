"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { ArrowUpRight, Braces, Clock3, LockKeyhole, NotebookText, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { sourceLines } from "@/shared/contracts/code-review";
import { ManualBadge, Signature } from "./review-meta";
import { panel } from "../presentation";
import { CodeEditor } from "./code-editor";
import { CodeListing } from "./code-listing";
import { languageLabels, type Submission } from "./work-types";
import styles from "./code-review.module.css";

export function SubmittedCode({ submission }: { submission: Submission }) {
  return <section className={panel} aria-label="Submitted code">
    <div className={styles.heading}>
      <h2>Submitted code</h2>
      <span className={styles.lock}><LockKeyhole aria-hidden size={15} />
        {submission.language && languageLabels[submission.language]} · Read only
      </span>
    </div>
    {submission.language && <CodeEditor language={submission.language} value={submission.sourceCode ?? ""}
      readOnly compactLines={sourceLines(submission.sourceCode ?? "").length} />}
  </section>;
}

export function ManualEvaluation({ submission, maxScore, previous = false }: {
  submission: Submission; maxScore: number; previous?: boolean;
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [index, setIndex] = useState(0);
  const review = submission.reviews[index];
  const draft = !submission.submittedAt;
  return <section className={`${panel} ${styles.evaluation}`} id="evaluation" aria-label="Evaluation">
    <div className={styles.heading}>
      <h2>Evaluation</h2>
      <ManualBadge />
    </div>
    {previous && <Link className={styles.previous} href={`/app/submissions/${submission.id}#evaluation`}>
      Review of attempt {submission.attemptNumber}<ArrowUpRight size={16} aria-hidden />
    </Link>}
    {review ? <>
      {submission.reviews.length > 1 && <label className="ui-field__label">Review history
        <select className="ui-control mt-1" value={index} onChange={event => setIndex(Number(event.currentTarget.value))}>
          {submission.reviews.map((item, i) => <option key={i} value={i}>
            {i === 0 ? "Latest review" : `Review ${submission.reviews.length - i}`} · {item.reviewerName} · {item.score} / {maxScore}
          </option>)}
        </select>
      </label>}
      <div className={styles.byline}>
        <Signature review={review} />
        <div className={styles.score}>
          <span className="sr-only">Score </span><strong>{review.score}</strong> / {maxScore}
        </div>
      </div>
      <Tabs.Root defaultValue="code" className="min-w-0">
        <Tabs.List className={styles.tabs} aria-label="Manual evaluation">
          <Tabs.Trigger value="code"><Braces aria-hidden size={17} />Reviewed code</Tabs.Trigger>
          <Tabs.Trigger value="notes"><NotebookText aria-hidden size={17} />Extra notes</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="code" className="pt-4">
          <CodeListing key={index} submission={submission} comments={review.lineComments} />
          {!review.lineComments.length && <p className="mt-3 text-sm text-muted">Your leader left feedback in Extra notes.</p>}
        </Tabs.Content>
        <Tabs.Content value="notes" className={styles.notes}>
          <p>{review.notes || "Your leader left all feedback on the code. There are no extra notes."}</p>
        </Tabs.Content>
      </Tabs.Root>
    </> : submission.status === "GRADED" ? <div className="grid gap-2">
      <p>Previous grade · {submission.finalScore} / {maxScore}</p>
      {submission.feedback && <p className="whitespace-pre-wrap">{submission.feedback}</p>}
      <p className="text-sm text-muted">No signed review is available for this attempt.</p>
    </div> : <div className={styles.empty}>
      {!draft && <strong role="status"><Clock3 size={17} aria-hidden />Awaiting manual review</strong>}
      <p>{draft ? "After you submit, a club leader will review your code and leave a score, line comments or extra notes here."
        : "A club leader will read your submitted code and publish feedback here."} Automated grading is off.</p>
      {!draft && <Button variant="outline" className="w-fit" pending={refreshing} pendingLabel="Checking…"
        onClick={() => startTransition(() => router.refresh())}><RefreshCw size={15} aria-hidden />Check for review</Button>}
    </div>}
  </section>;
}
