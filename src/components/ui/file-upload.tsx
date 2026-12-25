"use client";

import { Upload, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { IconButton } from "./button";
import { Progress, Status, type Tone } from "./feedback";

interface FileFormat {
  label: string;
  mime: string;
  extension: string;
}

export type FileUploadState =
  | { phase: "idle" }
  | { phase: "selected" | "verifying" | "ready"; fileName: string }
  | { phase: "uploading"; fileName: string; sentBytes: number; totalBytes: number }
  | { phase: "error"; fileName: string; message: string };

const phaseLabel: Record<Exclude<FileUploadState["phase"], "idle">, { text: string; tone: Tone }> = {
  selected: { text: "Selected", tone: "neutral" },
  uploading: { text: "Uploading", tone: "info" },
  verifying: { text: "Verifying", tone: "warning" },
  ready: { text: "Ready", tone: "success" },
  error: { text: "Upload failed", tone: "danger" },
};

export function FileUpload({
  label, formats, maxBytes, state, onSelect, onRemove, disabled = false,
}: {
  label: string;
  formats: readonly FileFormat[];
  maxBytes: number;
  state: FileUploadState;
  onSelect: (file: File) => void;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [selectionError, setSelectionError] = useState("");
  const busy = disabled || state.phase === "uploading" || state.phase === "verifying";
  const formatLabels = [...new Set(formats.map(({ label: format }) => format))].join(", ");
  const limit = `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(maxBytes / 1024 / 1024)} MB`;
  const describedBy = [
    `${id}-help`, selectionError && `${id}-error`, state.phase === "error" && `${id}-upload-error`,
  ].filter(Boolean).join(" ");

  function select(files: FileList | null) {
    if (busy || !files?.length) return;
    if (files.length > 1) {
      setSelectionError("Choose one file at a time.");
      return;
    }
    const file = files[0];
    const validType = formats.some(({ mime, extension }) =>
      file.name.toLowerCase().endsWith(extension.toLowerCase()) && (!file.type || file.type === mime));
    if (!validType) {
      setSelectionError(`Choose a file in one of these formats: ${formatLabels}.`);
      return;
    }
    if (file.size === 0 || file.size > maxBytes) {
      setSelectionError(file.size === 0 ? "Choose a file with content." : `Choose a file no larger than ${limit}.`);
      return;
    }
    setSelectionError("");
    onSelect(file);
  }

  return (
    <div className="ui-file">
      <input type="file" id={id} ref={picker} className="sr-only ui-file__input" disabled={busy}
        accept={formats.flatMap(({ mime, extension }) => [mime, extension]).join(",")}
        aria-describedby={describedBy} aria-invalid={selectionError || state.phase === "error" ? true : undefined}
        onChange={(event) => { select(event.currentTarget.files); event.currentTarget.value = ""; }} />
      <label htmlFor={id} className="ui-file__drop" data-disabled={busy || undefined}
        onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
        onDrop={(event) => { event.preventDefault(); select(event.dataTransfer.files); }}>
        <span className="ui-file__icon"><Upload aria-hidden="true" size={20} /></span>
        <span><strong>{label}</strong><span className="ui-file__instruction">Choose a file or drag it here</span></span>
      </label>
      <p className="ui-field__help" id={`${id}-help`}>{formatLabels} · Up to {limit}</p>
      {selectionError ? <p className="ui-field__error" id={`${id}-error`} role="alert">{selectionError}</p> : null}
      <div className="ui-file__result">
        <div className="ui-file__status" role="status" aria-live="polite">
          {state.phase !== "idle" ? <>
            <span className="ui-file__name">{state.fileName}</span>
            <Status tone={phaseLabel[state.phase].tone}>{phaseLabel[state.phase].text}</Status>
          </> : null}
        </div>
        {state.phase !== "idle" && onRemove ? <IconButton label="Remove selected file" disabled={disabled} onClick={() => {
          setSelectionError("");
          onRemove();
          picker.current?.focus();
        }}><X size={16} aria-hidden="true" /></IconButton> : null}
      </div>
      {state.phase === "uploading"
        ? <Progress label="Upload bytes" value={state.sentBytes} max={state.totalBytes} /> : null}
      {state.phase === "error" ? <p id={`${id}-upload-error`} role="alert" className="ui-field__error">{state.message}</p> : null}
    </div>
  );
}
