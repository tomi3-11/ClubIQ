"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { usePrivateAttachmentFiles, type PrivateFile } from "@/components/ui/private-attachments";
import { RichDocumentView } from "@/components/ui/rich-document";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import { panel } from "@/app/(member)/app/presentation";
import type { getReportRevision } from "@/server/modules/reports/service";
import { ActionError, ConfirmMutation, useAdminAction } from "../actions";
import { EditorToolbar } from "./editor-toolbar";
import { audience, type Visibility } from "./report-display";
import { reportDocument, reportHasContent, reportImageIds } from "./report-document";
import { reportExtensions } from "./report-editor-extensions";
import { ReportImages } from "./report-images";

type Revision = Awaited<ReturnType<typeof getReportRevision>>;

export function ReportEditor({ initial, images, uploads, visibility, sessionTitle }: {
  initial: Revision; images: PrivateFile[]; uploads: boolean; visibility: Visibility; sessionTitle?: string;
}) {
  const [version, setVersion] = useState(initial.version ?? 1);
  const [draft, setDraft] = useState(() => ({
    title: initial.title, summary: initial.summary, document: initial.contentJson,
    additional: initial.files.filter((file) => !reportImageIds(initial.contentJson).includes(file.id)).map(({ id }) => id),
  }));
  const [saved, setSaved] = useState(draft);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string>();
  const [invalid, setInvalid] = useState<string>();
  const { pending, error, run } = useAdminAction();
  const attachments = usePrivateAttachmentFiles(images);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const path = `/admin/report-revisions/${initial.revisionId}`;
  const fileIds = [...new Set([...reportImageIds(draft.document), ...draft.additional])];
  const readFiles = attachments.files.filter(({ state }) => state === "READY").map((file) => ({
    ...file, name: file.originalName, alt: null,
  }));
  const editor = useEditor({
    immediatelyRender: false, extensions: reportExtensions, content: initial.contentJson,
    editorProps: { attributes: {
      role: "textbox", "aria-label": "Report body", "aria-multiline": "true",
      class: "min-h-80 min-w-0 break-words px-4 py-5 sm:px-7 [&_figure]:my-4 [&_img]:max-w-full [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:bg-sage [&_pre]:p-3 [&_ol]:list-decimal [&_ul]:list-disc [&_li]:ml-6 [&_p]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_a]:underline",
    } },
    onUpdate({ editor }) {
      setInvalid(undefined);
      setDraft((draft) => ({ ...draft, document: reportDocument(editor.getJSON()) }));
    },
  });

  useUnsavedNavigation(dirty, "Leave this report with unsaved changes?");
  useEffect(() => {
    editor?.setEditable(!pending && !preview, false);
  }, [editor, pending, preview]);

  async function save() {
    if (!dirty || pending) return;
    if (!draft.title.trim() || !draft.summary.trim()) {
      setInvalid("Enter a report title and summary.");
      return;
    }
    if (new TextEncoder().encode(JSON.stringify(draft.document)).length > 262_144) {
      setInvalid("The report body must be at most 256 KiB.");
      return;
    }
    if (fileIds.length > 30 || fileIds.some((id) => !readFiles.some((item) => item.id === id))) {
      setInvalid("Attach up to 30 verified images allocated to this report.");
      return;
    }
    setInvalid(undefined);
    setMessage(undefined);
    const result = await run<Revision>(path, {
      version, title: draft.title.trim(), summary: draft.summary.trim(), contentJson: draft.document, fileIds,
    }, "PATCH");
    if (result && result.version !== undefined) {
      setVersion(result.version);
      setSaved(draft);
      setMessage("Draft saved.");
    }
  }

  const autosave = useEffectEvent(() => { void save(); });
  useEffect(() => {
    if (!dirty || pending || error || invalid) return;
    const timer = window.setTimeout(autosave, 1500);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, pending, error, invalid]);

  function removeReference(id: string) {
    if (!editor || pending) return;
    const locations: Array<{ pos: number; size: number }> = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "image" && node.attrs.fileId === id) locations.push({ pos, size: node.nodeSize });
    });
    if (locations.length) {
      const transaction = editor.state.tr;
      for (const { pos, size } of locations.reverse()) transaction.delete(pos, pos + size);
      editor.view.dispatch(transaction);
    }
    setDraft((draft) => ({ ...draft, additional: draft.additional.filter((item) => item !== id) }));
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm text-muted">Revision {initial.revisionNumber} · Version {version} · {audience[visibility]}</p>
        <Button pending={pending} pendingLabel="Saving draft…" disabled={!dirty} onClick={save}>Save draft</Button>
        <Button variant="outline" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? "Back to editor" : "Preview draft"}</Button>
        {!dirty && reportHasContent(saved.document) && <ConfirmMutation label="Publish report" path={`${path}/publish`}
          body={{ version }} description={`Publish revision ${initial.revisionNumber} for ${audience[visibility].toLowerCase()}${sessionTitle ? ` as the report for ${sessionTitle}` : ""}. The revision becomes read-only.`} />}
      </div>
      {dirty && !pending && <p role="status" className="text-sm text-muted">Unsaved changes</p>}
      {!dirty && message && <p role="status" className="text-sm text-primary">{message}</p>}
      {!dirty && !reportHasContent(saved.document) && <p className="text-sm text-muted">Add report content before publishing.</p>}
      {invalid && <p role="alert" className="ui-field__error">{invalid}</p>}
      <ActionError error={error} />
      {error?.stale && <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(JSON.stringify(draft, null, 2)); setMessage("Draft copied."); }
          catch { setMessage("Clipboard unavailable."); }
        }}>Copy draft text</Button>
        {message && <p role="status">{message}</p>}
      </div>}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        {preview ? <article className={`${panel} max-w-4xl`} aria-label="Report draft preview">
          <p className="text-sm font-semibold text-primary">Draft preview</p><h2>{draft.title || "Untitled report"}</h2>
          <p className="font-semibold">{draft.summary}</p><RichDocumentView document={draft.document} files={readFiles} />
        </article> : <section className="grid min-w-0 max-w-4xl gap-4 rounded-editorial-card border border-border bg-surface">
          <div className="grid gap-4 p-5">
            <TextField label="Report title" required maxLength={120} value={draft.title} disabled={pending} onChange={(event) => {
              const title = event.currentTarget.value;
              setInvalid(undefined);
              setDraft((draft) => ({ ...draft, title }));
            }} />
            <TextArea label="Summary" rows={2} maxLength={2000} value={draft.summary} disabled={pending} onChange={(event) => {
              const summary = event.currentTarget.value;
              setInvalid(undefined);
              setDraft((draft) => ({ ...draft, summary }));
            }} />
          </div>
          {editor ? <><EditorToolbar editor={editor} disabled={pending} /><EditorContent editor={editor} /></>
            : <p role="status" className="p-5 text-muted">Loading report editor…</p>}
        </section>}
        <details className="rounded-editorial-card border border-border bg-surface p-4" open>
          <summary className="cursor-pointer font-semibold">Report images</summary>
          <div className="mt-3"><ReportImages reportId={initial.reportId} attachments={attachments}
            available={uploads} disabled={pending || preview || !editor} attached={fileIds} remove={removeReference}
            insert={(id, alt, title) => {
              if (!editor || pending || preview) return;
              editor.chain().focus().insertContent({ type: "image", attrs: { fileId: id, alt, title: title || null } }).run();
            }} /></div>
        </details>
      </div>
    </>
  );
}
