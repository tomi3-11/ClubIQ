"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { safeReportLink } from "./report-document";

export function EditorToolbar({ editor, disabled, subject = "Report" }: { editor: Editor; disabled: boolean; subject?: string }) {
  const [link, setLink] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      paragraph: editor.isActive("paragraph"), h2: editor.isActive("heading", { level: 2 }),
      h3: editor.isActive("heading", { level: 3 }), bold: editor.isActive("bold"), italic: editor.isActive("italic"),
      strike: editor.isActive("strike"), code: editor.isActive("code"), link: editor.isActive("link"),
      bullet: editor.isActive("bulletList"), ordered: editor.isActive("orderedList"),
      quote: editor.isActive("blockquote"), codeBlock: editor.isActive("codeBlock"),
      undo: editor.can().undo(), redo: editor.can().redo(),
    }),
  });

  function applyLink() {
    const href = link.trim();
    if (!safeReportLink(href)) {
      setError("Enter an HTTPS link without embedded credentials.");
      return;
    }
    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setOpen(false);
  }
  const actions = [
    { name: "Paragraph", active: state.paragraph, run: () => editor.chain().focus().setParagraph().run() },
    { name: "Heading 2", active: state.h2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { name: "Heading 3", active: state.h3, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { name: "Bold", active: state.bold, run: () => editor.chain().focus().toggleBold().run() },
    { name: "Italic", active: state.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { name: "Strike", active: state.strike, run: () => editor.chain().focus().toggleStrike().run() },
    { name: "Inline code", active: state.code, run: () => editor.chain().focus().toggleCode().run() },
    { name: "Bulleted list", active: state.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
    { name: "Numbered list", active: state.ordered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { name: "Quote", active: state.quote, run: () => editor.chain().focus().toggleBlockquote().run() },
    { name: "Code block", active: state.codeBlock, run: () => editor.chain().focus().toggleCodeBlock().run() },
  ];
  return (
    <div role="group" aria-label={`${subject} formatting`} className="sticky top-0 z-10 flex flex-wrap gap-1 border-b border-border bg-surface p-2">
      {actions.map(({ name, active, run }) => <Button key={name} variant={active ? "primary" : "ghost"}
        disabled={disabled} aria-pressed={active} onClick={run}>{name}</Button>)}
      <Dialog open={open} onOpenChange={(next) => {
        if (next) { setLink(editor.getAttributes("link").href ?? ""); setError(undefined); }
        setOpen(next);
      }} trigger={<Button variant={state.link ? "primary" : "ghost"} disabled={disabled}>Link</Button>}
        title={`${subject} link`} description="Use a secure HTTPS link."
        actions={<Button onClick={applyLink}>Set link</Button>}>
        <TextField label="HTTPS URL" value={link} maxLength={1024} type="url" onChange={(event) => setLink(event.currentTarget.value)} />
        {error && <p role="alert" className="ui-field__error">{error}</p>}
      </Dialog>
      {state.link && <Button variant="ghost" disabled={disabled} onClick={() => editor.chain().focus().unsetLink().run()}>Remove link</Button>}
      <Button variant="ghost" disabled={disabled || !state.undo} onClick={() => editor.chain().focus().undo().run()}>Undo</Button>
      <Button variant="ghost" disabled={disabled || !state.redo} onClick={() => editor.chain().focus().redo().run()}>Redo</Button>
    </div>
  );
}
