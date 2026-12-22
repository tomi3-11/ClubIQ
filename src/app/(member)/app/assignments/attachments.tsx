"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { fileStatusLabels, PrivateAttachmentUpload, usePrivateAttachmentFiles } from "@/components/ui/private-attachments";
import { Dialog } from "@/components/ui/overlays";
import { fileDownload } from "@/components/ui/rich-document";
import type { DraftFile } from "./work-types";
import { apiErrorMessage, apiRequest } from "@/shared/api-request";

const format = [{ label: "PDF", mime: "application/pdf", extension: ".pdf" }];
export function DraftAttachments({ submissionId, initial, selected, saved, onSelect, onAvailability, uploads, disabled }: {
  submissionId: string;
  initial: DraftFile[];
  selected: string[];
  saved: string[];
  onSelect: (value: string[]) => void;
  onAvailability: (ready: string[]) => void;
  uploads: boolean;
  disabled: boolean;
}) {
  const { files, setFiles, error, setError, waiting, checking, checkStatus } = usePrivateAttachmentFiles(initial);
  const [deleting, setDeleting] = useState<string>();
  const [uploading, setUploading] = useState(false);
  useEffect(() => onAvailability(files.filter((file) => file.state === "READY").map((file) => file.id)), [files, onAvailability]);

  async function remove(id: string) {
    setDeleting(id);
    setError(undefined);
    try {
      await apiRequest<void>(`/files/${id}`, { method: "DELETE" });
      setFiles((list) => list.filter((item) => item.id !== id));
    } catch (error) {
      setError(apiErrorMessage(error));
    } finally {
      setDeleting(undefined);
    }
  }

  return (
    <section className="grid gap-3" aria-label="PDF attachments">
      <h2>PDF attachment</h2>
      {uploads ? <PrivateAttachmentUpload scope={{ purpose: "STUDENT_REPORT", intendedResourceType: "submission" }}
        resourceId={submissionId} formats={format} maxBytes={10 * 1024 ** 2} label="Choose PDF" uploadLabel="Upload PDF"
        disabled={disabled} onAllocate={(row) => setFiles((list) => [...list, row])} onUploading={setUploading} />
        : <p className="text-muted">File scanning is unavailable.</p>}
      {waiting && <Button variant="outline" className="w-fit" pending={checking} pendingLabel="Checking…"
        onClick={checkStatus}>Check attachment status</Button>}
      {!!files.length && (
        <ul className="m-0 grid list-none gap-2 p-0">
          {files.map((file) => (
            <li key={file.id} className="grid gap-2 rounded border border-border p-3">
              <p className="break-words font-semibold">{file.originalName}</p>
              <p role="status" className="text-sm text-muted">{fileStatusLabels[file.state]}</p>
              {file.state === "READY" && (
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={selected.includes(file.id)} className="size-4 accent-primary"
                      disabled={disabled || deleting === file.id || (!selected.includes(file.id) && selected.length >= 10)}
                      onChange={(event) => onSelect(event.currentTarget.checked ? [...selected, file.id] : selected.filter((id) => id !== file.id))} />
                    Attach to draft
                  </label>
                  <a href={fileDownload(file.id)} className="underline">Download PDF</a>
                </div>
              )}
              {!selected.includes(file.id) && !saved.includes(file.id) && (
                <div><Dialog trigger={<Button variant="ghost" disabled={disabled || uploading}>Delete file</Button>}
                  title="Delete this file?" description="This removes the unreferenced upload from your draft."
                  actions={<Button variant="danger" pending={deleting === file.id} onClick={() => remove(file.id)}>Delete PDF</Button>}>
                  {error && <p role="alert" className="ui-field__error">{error}</p>}
                </Dialog></div>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="ui-field__error">{error}</p>}
    </section>
  );
}
