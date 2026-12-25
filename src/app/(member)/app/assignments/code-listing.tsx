"use client";

import { Check, ChevronLeft, ChevronRight, FileCode2, MessageSquareText, Pencil, Plus, Trash2 } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { maxCommentLength, maxLineComments, sourceLines, type LineComment } from "@/shared/contracts/code-review";
import { languageLabels, type Submission } from "./work-types";
import styles from "./code-review.module.css";

const pageSize = 80;
type Source = Pick<Submission, "language" | "sourceCode">;
type Token = { offset: number; type: string };

// Monaco loads its language definitions on demand. Only use token offsets and
// render the original source as text, even if the submission contains markup.
function useTokens(source: string, language: Source["language"]) {
  const [result, setResult] = useState<{ source: string; language: Source["language"]; tokens: Token[][] }>();
  useEffect(() => {
    if (!language || source.length > 16_384) return;
    let disposed = false;
    void import("./monaco-runtime").then(async ({ editor }) => {
      await editor.colorize("", language, {});
      if (!disposed) setResult({ source, language, tokens: editor.tokenize(source, language) });
    }).catch(() => { /* The numbered source remains readable without highlighting. */ });
    return () => { disposed = true; };
  }, [source, language]);
  return result?.source === source && result.language === language ? result.tokens : undefined;
}

const CodeLine = memo(function CodeLine({ value, tokens }: { value: string; tokens?: Token[] }) {
  return <code dir="ltr">{tokens?.length ? tokens.map(({ offset, type }, index) =>
    <span key={offset} data-token={type.split(".")[0]}>{value.slice(offset, tokens[index + 1]?.offset)}</span>) : value}</code>;
});

export function CodeListing({ submission, comments, onChange, disabled = false }: {
  submission: Source; comments: LineComment[]; onChange?: (comments: LineComment[]) => void; disabled?: boolean;
}) {
  const source = submission.sourceCode ?? "";
  const lines = useMemo(() => sourceLines(source), [source]);
  const tokens = useTokens(source, submission.language);
  const [editing, setEditing] = useState<number>();
  const [page, setPage] = useState(0);
  const start = page * pageSize;
  const byLine = new Map(comments.map(item => [item.line, item.comment]));
  const listing = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);

  function jumpTo(line: number) {
    setPage(Math.floor((line - 1) / pageSize));
    requestAnimationFrame(() => {
      const row = listing.current?.querySelector<HTMLElement>(`[data-line="${line}"]`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center" });
    });
  }

  function change(line: number, comment?: string) {
    const next = comments.filter(item => item.line !== line);
    if (comment !== undefined) next.push({ line, comment });
    onChange?.(next.sort((a, b) => a.line - b.line));
  }

  function finish(line: number, remove = false) {
    if (remove) change(line);
    setEditing(undefined);
    listing.current?.querySelector<HTMLButtonElement>(`[data-line="${line}"] button`)?.focus();
  }

  const count = comments.length;
  const summary = `${count} ${count === 1 ? "comment" : "comments"}`;
  return <div className={styles.listing}>
    <div className={styles.sourceBar}>
      <span><FileCode2 size={17} aria-hidden />{submission.language ? languageLabels[submission.language] : "Code"}
        <span>· {lines.length} {lines.length === 1 ? "line" : "lines"}</span>
      </span>
      {count ? <label className={styles.jump}>
        <MessageSquareText size={15} aria-hidden />
        <select aria-label="Jump to comment" value="" onChange={event => jumpTo(Number(event.currentTarget.value))}>
          <option disabled value="">{summary}</option>
          {comments.map(item => <option value={item.line} key={item.line}>Line {item.line}</option>)}
        </select>
      </label> : onChange && <span>{summary}</span>}
    </div>
    {lines.length > pageSize && <div className={styles.pager}>
      <IconButton label="Previous lines" disabled={!page} onClick={() => jumpTo(start - pageSize + 1)}>
        <ChevronLeft size={17} aria-hidden />
      </IconButton>
      <span>Lines {start + 1}–{Math.min(start + pageSize, lines.length)}</span>
      <IconButton label="Next lines" disabled={start + pageSize >= lines.length} onClick={() => jumpTo(start + pageSize + 1)}>
        <ChevronRight size={17} aria-hidden />
      </IconButton>
    </div>}
    <div className={styles.rows} ref={listing} tabIndex={0} role="region" aria-label="Numbered source code">
      {lines.slice(start, start + pageSize).map((value, index) => {
        const line = start + index + 1;
        const comment = byLine.get(line);
        const annotated = comment !== undefined;
        const open = onChange && annotated && (editing === line || !comment.trim());
        const label = annotated ? `Edit comment on line ${line}` : `Add comment on line ${line}`;
        return <div key={line} tabIndex={-1} data-line={line} data-annotated={annotated || undefined} className={styles.row}>
          <div className={styles.line}>
            {onChange && <button type="button" aria-label={label} title={label} className={styles.add}
              disabled={disabled || (!annotated && count >= maxLineComments)} onClick={() => {
                if (!annotated) change(line, "");
                if (editing === line) editor.current?.focus();
                setEditing(line);
              }}>
              {annotated ? <Pencil size={14} aria-hidden /> : <Plus size={16} aria-hidden />}
            </button>}
            <span aria-hidden className={styles.number}>{line}</span>
            <CodeLine value={value} tokens={tokens?.[line - 1]} />
          </div>
          {annotated && <div className={styles.comment}>
            {open ? <>
              <TextArea ref={editing === line ? editor : undefined} label={`Comment on line ${line}`} rows={2}
                maxLength={maxCommentLength} value={comment} disabled={disabled} placeholder="What should the student know?"
                onChange={event => change(line, event.currentTarget.value)} />
              <div className={styles.commentActions}>
                <Button variant="ghost" disabled={disabled} onClick={() => finish(line, true)}>
                  <Trash2 size={15} aria-hidden />Remove
                </Button>
                <Button variant="outline" disabled={disabled || !comment.trim()} onClick={() => finish(line)}>
                  <Check size={16} aria-hidden />Done
                </Button>
              </div>
            </> : <>
              <strong><MessageSquareText size={15} aria-hidden /> Line {line}</strong>
              <p>{comment}</p>
            </>}
          </div>}
        </div>;
      })}
    </div>
    {onChange && count >= maxLineComments && <p className="p-3 text-sm" role="status">Limit of {maxLineComments} line comments reached. You can add more feedback in Extra notes.</p>}
  </div>;
}
