"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import type { ApiErrorBody } from "@/shared/contracts/api";

export function ExportReport({ path, filters = {}, revisions, publishedId, attendance }: {
  path: string;
  filters?: Record<string, string | undefined>;
  revisions?: Array<{ id: string; label: string }>;
  publishedId?: string | null;
  attendance: boolean;
}) {
  const [format, setFormat] = useState("pdf");
  const [revision, setRevision] = useState(publishedId ? "" : revisions?.[0]?.id ?? "");
  const [includeAttendance, setIncludeAttendance] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const collection = !revisions;

  async function download() {
    const params = new URLSearchParams({ format, includeAttendance: String(includeAttendance) });
    for (const [name, value] of Object.entries(filters)) if (value) params.set(name, value);
    if (revision) params.set("revisionId", revision);
    setPending(true);
    setNotice(undefined);
    setError(undefined);
    try {
      const response = await fetch(`/api/v1${path}?${params}`, { cache: "no-store", redirect: "error" });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as ApiErrorBody | null;
        setError(body?.error.message ?? "The report could not be exported.");
        return;
      }
      const blob = await response.blob();
      const contentType = format === "pdf" ? "application/pdf" : "text/markdown";
      if (!blob.type.startsWith(contentType) || !blob.size) {
        setError("The export response was unavailable.");
        return;
      }
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        const filename = response.headers.get("Content-Disposition")?.match(/filename="([A-Za-z0-9_.-]+)"/)?.[1];
        link.href = url;
        link.download = filename ?? `clubiq-report${collection ? "s" : ""}.${format}`;
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice("Export ready. Check your downloads.");
    } catch {
      setError("The export could not be prepared. Try again.");
    } finally {
      setPending(false);
    }
  }

  const label = collection ? "Export collection" : "Export report";
  return (
    <Dialog trigger={<Button variant="outline">{label}</Button>} title={label}
      description={collection ? "Export up to 20 published reports matching the current filters." : "Download the selected revision for leadership use."}
      actions={<Button pending={pending} pendingLabel="Preparing export…" onClick={download}>Download {format === "pdf" ? "PDF" : "Markdown"}</Button>}>
      <div className="grid gap-3">
        <label className="ui-field__label grid gap-1">Format
          <select className="ui-control" value={format} disabled={pending} onChange={(event) => setFormat(event.currentTarget.value)}>
            <option value="pdf">PDF</option><option value="md">Markdown</option>
          </select>
        </label>
        {revisions && <label className="ui-field__label grid gap-1">Revision
          <select className="ui-control" value={revision} disabled={pending} onChange={(event) => setRevision(event.currentTarget.value)}>
            {publishedId && <option value="">Current published revision</option>}
            {revisions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>}
        {attendance && <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1 size-4 accent-primary" checked={includeAttendance} disabled={pending}
            onChange={(event) => setIncludeAttendance(event.currentTarget.checked)} /> Include attendance totals
        </label>}
        {error && <p role="alert" className="ui-field__error">{error}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      </div>
    </Dialog>
  );
}
