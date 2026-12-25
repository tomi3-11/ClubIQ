"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { editor, Environment } from "monaco-editor";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import type { Language } from "./work-types";

type MonacoGlobal = typeof globalThis & { MonacoEnvironment?: Environment };

type EditorProps = { language: Language; value: string } & (
  | { onChange: (value: string) => void; readOnly: boolean; compactLines?: never }
  | { onChange?: never; readOnly: true; compactLines: number }
);

export function CodeEditor({ language, value, onChange, readOnly, compactLines }: EditorProps) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<editor.IStandaloneCodeEditor | null>(null);
  const editorApi = useRef<typeof editor | null>(null);
  const [plain, setPlain] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [tall, setTall] = useState(false);
  const [contentHeight, setContentHeight] = useState<number>();
  const initial = useEffectEvent(() => ({ language, value, readOnly }));
  const updateValue = useEffectEvent((next: string) => { if (!readOnly && value !== next) onChange?.(next); });

  useEffect(() => {
    const element = container.current;
    if (!element || plain) return;
    let disposed = false;
    let model: editor.ITextModel | undefined;
    let subscription: { dispose: () => void } | undefined;
    let sizing: { dispose: () => void } | undefined;

    async function load() {
      (globalThis as MonacoGlobal).MonacoEnvironment ??= {
        getWorker: () => new Worker(new URL("./monaco-worker.ts", import.meta.url), { type: "module" }),
      };
      try {
        const { editor } = await import("./monaco-runtime");
        if (disposed || !element) return;
        const options = initial();
        model = editor.createModel(options.value, options.language);
        const code = editor.create(element, {
          model, theme: "vs", fontSize: 14, automaticLayout: true, scrollBeyondLastLine: false,
          minimap: { enabled: false }, contextmenu: false, ariaLabel: "Source code editor",
          readOnly: options.readOnly, tabFocusMode: true, bracketPairColorization: { enabled: true },
          padding: { top: 12, bottom: 12 }, lineNumbersMinChars: 3, folding: !compactLines, lineHeight: 22,
          wordWrap: "on",
        });
        instance.current = code;
        editorApi.current = editor;
        subscription = code.onDidChangeModelContent(() => updateValue(code.getValue()));
        if (compactLines) {
          const fit = () => setContentHeight(Math.min(356, Math.max(136, code.getContentHeight() + 2)));
          sizing = code.onDidContentSizeChange(fit);
          fit();
        }
        setReady(true);
      } catch {
        if (!disposed) setUnavailable(true);
      }
    }
    void load();
    return () => {
      disposed = true;
      subscription?.dispose();
      sizing?.dispose();
      instance.current?.dispose();
      instance.current = null;
      model?.dispose();
    };
  }, [plain, compactLines]);

  useEffect(() => {
    const model = instance.current?.getModel();
    if (!model) return;
    if (model.getLanguageId() !== language) editorApi.current?.setModelLanguage(model, language);
    if (model.getValue() !== value) model.setValue(value);
    instance.current?.updateOptions({ readOnly });
  }, [language, value, readOnly]);

  const fallback = plain || unavailable;
  const rows = compactLines ? Math.max(5, Math.min(14, compactLines + 1)) : 14;
  return (
    <div className="grid min-w-0 gap-2">
      <div className={`flex flex-wrap gap-2 ${compactLines ? "order-last" : ""}`}>
        {!unavailable && <Button variant="ghost" onClick={() => { setPlain(!plain); setReady(false); }}>
          {plain ? "Use syntax editor" : "Use plain textarea"}
        </Button>}
        <Button variant="ghost" aria-pressed={tall} onClick={() => setTall(!tall)}>Tall editor</Button>
      </div>
      {unavailable && <p role="status" className="text-sm text-muted">The syntax editor is unavailable. Showing plain text.</p>}
      {fallback ? (
        <TextArea label="Source code" value={value} onChange={(event) => onChange?.(event.currentTarget.value)}
          readOnly={readOnly} spellCheck={false} rows={tall ? 23 : rows} className="font-mono" />
      ) : (
        <>
          {!ready && <p role="status" className="text-sm text-muted">Loading syntax editor…</p>}
          <div ref={container} className={`min-w-0 overflow-hidden rounded-lg border border-border ${tall ? "h-[34rem]" : "h-[22rem]"}`}
            style={compactLines && !tall ? { height: contentHeight ?? 26 + rows * 22 } : undefined} />
        </>
      )}
    </div>
  );
}
