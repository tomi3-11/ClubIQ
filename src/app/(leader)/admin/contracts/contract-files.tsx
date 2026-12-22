"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  fileStatusLabels, PrivateAttachmentUpload, usePrivateAttachmentFiles, type PrivateFile,
} from "@/components/ui/private-attachments";
import { fileDownload } from "@/components/ui/rich-document";
import type { ApiErrorBody } from "@/shared/contracts/api";
import type { appendDocument } from "@/server/modules/partners/registry";
import { ActionError, useAdminAction } from "../actions";

const pdf = [{ label: "PDF", mime: "application/pdf", extension: ".pdf" }];
const bytes = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 1 });
export function ContractDocumentDownload({ id, name }: { id: string; name: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(fileDownload(id), { cache: "no-store", redirect: "error" });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as ApiErrorBody | null;
        setError(body?.error.message ?? "The document is unavailable.");
        return;
      }
      const pdf = await response.blob();
      if (pdf.type !== "application/pdf" || !pdf.size) {
        setError("The document is unavailable.");
        return;
      }
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("The document could not be downloaded. Try again.");
    } finally {
      setPending(false);
    }
  }
  return <div className="grid gap-2">
    <Button variant="outline" pending={pending} pendingLabel="Downloading…" onClick={download}>Download<span className="sr-only"> {name}</span></Button>
    {error && <p role="alert" className="ui-field__error">{error}</p>}
  </div>;
}

export function ContractFileUpload({ id, version, initial, uploadsEnabled }: {
  id: string; version: number; initial: PrivateFile[]; uploadsEnabled: boolean;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [latest, setLatest] = useState(version);
  const [notice, setNotice] = useState("");
  const { pending, error, run } = useAdminAction();
  const draft = usePrivateAttachmentFiles(initial);
  async function attach(fileId: string) {
    setNotice("");
    const result = await run<Awaited<ReturnType<typeof appendDocument>>>(`/admin/contracts/${id}/documents`, {
      version: Math.max(version, latest), fileId,
    }, "POST");
    if (!result) return;
    setLatest(result.contractVersion);
    draft.setFiles((files) => files.filter((file) => file.id !== fileId));
    setNotice(`Added document revision ${result.revisionNumber}.`);
    router.refresh();
  }
  return <div className="grid min-w-0 gap-3">
    <h3>Add document</h3>
    {uploadsEnabled ? <PrivateAttachmentUpload scope={{ purpose: "CONTRACT_PDF", intendedResourceType: "contract" }}
      resourceId={id} formats={pdf} maxBytes={10 * 1024 ** 2} label="Contract PDF" uploadLabel="Upload PDF"
      disabled={pending || uploading} onAllocate={(file) => draft.setFiles((files) => [...files, file])} onUploading={setUploading} />
      : <p>New uploads are unavailable until private storage and scanning are configured.</p>}
    {!!draft.files.length && <ul className="m-0 grid list-none gap-2 p-0">
      {draft.files.map((file) => <li className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3" key={file.id}>
        <div className="min-w-0"><p className="break-all font-semibold">{file.originalName}</p>
          <p className="text-sm text-muted" role="status">{fileStatusLabels[file.state]} · {bytes.format(file.sizeBytes / 1024)} KiB</p>
        </div>
        <Button variant="outline" disabled={file.state !== "READY" || pending || !!error?.stale} onClick={() => attach(file.id)}>
          Attach {file.originalName}
        </Button>
      </li>)}
    </ul>}
    {draft.waiting && <Button variant="outline" className="w-fit" pending={draft.checking} pendingLabel="Checking…"
      onClick={draft.checkStatus}>Check scan status</Button>}
    {draft.error && <p role="alert" className="ui-field__error">{draft.error}</p>}
    <ActionError error={error} />
    {notice && <p role="status">{notice}</p>}
  </div>;
}
