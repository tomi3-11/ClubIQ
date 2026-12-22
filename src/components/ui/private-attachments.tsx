"use client";

import { useEffect, useRef, useState } from "react";
import { ApiRequestError, apiErrorMessage, apiRequest } from "@/shared/api-request";
import type { getFile } from "@/server/modules/files/service";
import { Button } from "./button";
import { FileUpload, type FileUploadState } from "./file-upload";

export type PrivateFile = Awaited<ReturnType<typeof getFile>>;
type Allocation = PrivateFile & { upload: { pathname: string; handleUploadUrl: string; clientPayload: string } };
type Scope = { purpose: "REPORT_IMAGE"; intendedResourceType: "report" } |
  { purpose: "STUDENT_REPORT"; intendedResourceType: "submission" } |
  { purpose: "CONTRACT_PDF"; intendedResourceType: "contract" };
type Format = { label: string; mime: string; extension: string };

export const fileStatusLabels = {
  ALLOCATED: "Awaiting verification", QUARANTINED: "Scanning", READY: "Ready", REJECTED: "Rejected", DELETED: "Deleted",
} as const;

export function usePrivateAttachmentFiles(initial: PrivateFile[]) {
  const [files, setFiles] = useState(initial);
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const waiting = files.filter(({ state }) => state === "ALLOCATED" || state === "QUARANTINED").map(({ id }) => id).join(",");

  async function check(ids: string[], signal?: AbortSignal) {
    const results = await Promise.all(ids.map((id) => apiRequest<PrivateFile>(`/files/${id}`, { signal })));
    setFiles((files) => files.map((file) => results.find((entry) => entry.id === file.id) ?? file).filter((file) => file.state !== "DELETED"));
  }

  useEffect(() => {
    if (!waiting) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let checks = 0;
    function schedule(delay = 4000) {
      clearTimeout(timer);
      if (document.hidden || checks >= 20 || controller.signal.aborted) return;
      timer = setTimeout(async () => {
        checks += 1;
        try {
          await check(waiting.split(","), controller.signal);
          schedule();
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof ApiRequestError && [401, 403, 404].includes(error.status)) {
            setError(apiErrorMessage(error));
            return;
          }
          schedule(Math.max(4000, (error instanceof ApiRequestError ? error.retryAfter ?? 0 : 0) * 1000));
        }
      }, delay);
    }
    const resume = () => schedule();
    schedule();
    document.addEventListener("visibilitychange", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      controller.abort();
      clearTimeout(timer);
    };
  }, [waiting]);

  async function checkStatus() {
    if (!waiting) return;
    setChecking(true);
    setError(undefined);
    try { await check(waiting.split(",")); }
    catch (error) { setError(apiErrorMessage(error)); }
    finally { setChecking(false); }
  }

  return { files, setFiles, checking, waiting, checkStatus, error, setError };
}

export function PrivateAttachmentUpload({ scope, resourceId, formats, maxBytes, label, uploadLabel, disabled, onAllocate, onUploading }: {
  scope: Scope; resourceId: string; formats: Format[]; maxBytes: number; label: string; uploadLabel: string; disabled?: boolean;
  onAllocate: (file: PrivateFile) => void; onUploading?: (uploading: boolean) => void;
}) {
  const [choice, setChoice] = useState<File | null>(null);
  const [status, setStatus] = useState<FileUploadState>({ phase: "idle" });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function select(file: File | null) {
    setChoice(file);
    setStatus(file ? { phase: "selected", fileName: file.name } : { phase: "idle" });
  }

  async function uploadFile() {
    if (!choice || request.current) return;
    const type = formats.find(({ extension }) => choice.name.toLowerCase().endsWith(extension.toLowerCase()));
    if (!type) return;
    const file = choice;
    const controller = new AbortController();
    request.current = controller;
    setChoice(null);
    onUploading?.(true);
    setStatus({ phase: "uploading", fileName: file.name, sentBytes: 0, totalBytes: file.size });
    try {
      const allocation = await apiRequest<Allocation>("/files", { method: "POST", signal: controller.signal, body: {
        ...scope, intendedResourceId: resourceId, originalName: file.name, mimeType: type.mime, sizeBytes: file.size,
      } });
      const { upload: { pathname, handleUploadUrl, clientPayload }, ...row } = allocation;
      onAllocate(row);
      const { upload } = await import("@vercel/blob/client");
      await upload(pathname, file.type ? file : file.slice(0, file.size, type.mime), {
        access: "private", handleUploadUrl, clientPayload, abortSignal: controller.signal,
        onUploadProgress: ({ loaded, total }) => setStatus({ phase: "uploading", fileName: file.name, sentBytes: loaded, totalBytes: total }),
      });
      setStatus({ phase: "idle" });
    } catch (error) {
      if (!controller.signal.aborted) setStatus({ phase: "error", fileName: file.name,
        message: error instanceof ApiRequestError ? error.message : "Upload could not be completed. Check the attachment status before retrying." });
    } finally {
      request.current = null;
      onUploading?.(false);
    }
  }

  return (
    <div className="grid gap-2">
      <FileUpload label={label} formats={formats} maxBytes={maxBytes} state={status} disabled={disabled}
        onSelect={select} onRemove={choice ? () => select(null) : undefined} />
      {choice && <Button className="w-fit" variant="outline" disabled={disabled} onClick={uploadFile}>{uploadLabel}</Button>}
      {status.phase === "uploading" && <Button className="w-fit" variant="outline" onClick={() => {
        request.current?.abort();
        setStatus({ phase: "idle" });
      }}>Cancel upload</Button>}
    </div>
  );
}
