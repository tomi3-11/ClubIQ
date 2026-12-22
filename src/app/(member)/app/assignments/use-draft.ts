"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Revision, Submission } from "./work-types";
import { ApiRequestError, apiErrorMessage, apiRequest } from "@/shared/api-request";

export type DraftValues = {
  language: Submission["language"];
  sourceCode: string;
  writtenResponse: string;
  repositoryUrl: string;
  fileIds: string[];
};

export function textBytes(value: string) { return new TextEncoder().encode(value).length; }

function valuesFor(draft: Submission): DraftValues {
  return {
    language: draft.language,
    sourceCode: draft.sourceCode ?? "",
    writtenResponse: draft.writtenResponse ?? "",
    repositoryUrl: draft.repositoryUrl ?? "",
    fileIds: draft.files.map((file) => file.id),
  };
}

function validateText(value: string, limit: number, label: string) {
  if (value.includes("\0") || textBytes(value) > limit) {
    throw new ApiRequestError(`${label} must be at most ${limit / 1024} KiB and contain no null characters.`, 400);
  }
}

function updatePayload(snapshot: DraftValues, revision: Revision) {
  const required = revision.requiredDeliverables;
  if (revision.kind === "CODE") {
    validateText(snapshot.sourceCode, 65_536, "Source code");
    return { language: snapshot.language, sourceCode: snapshot.sourceCode || null };
  }
  const link = snapshot.repositoryUrl.trim();
  if (required.includes("text")) validateText(snapshot.writtenResponse, 32_768, "Written response");
  if (link && required.includes("repository")) {
    const url = URL.parse(link);
    if (link.length > 1024 || url?.protocol !== "https:" || url.username || url.password) {
      throw new ApiRequestError("Enter an HTTPS repository URL without embedded credentials.", 400);
    }
  }
  return {
    ...(required.includes("text") ? { writtenResponse: snapshot.writtenResponse || null } : {}),
    ...(required.includes("repository") ? { repositoryUrl: link || null } : {}),
    ...(required.includes("pdf") ? { fileIds: snapshot.fileIds } : {}),
  };
}

export function useDraft(submission: Submission, revision: Revision) {
  const [values, setValues] = useState(() => valuesFor(submission));
  const [saved, setSaved] = useState(() => valuesFor(submission));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const current = useRef(values);
  const baseline = useRef({ values: saved, version: submission.version });
  const saveInProgress = useRef<Promise<number> | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);

  const change = useCallback((update: Partial<DraftValues>) => {
    const next = { ...current.current, ...update };
    current.current = next;
    setValues(next);
    setError(undefined);
  }, []);

  const save = useCallback(async () => {
    while (saveInProgress.current) await saveInProgress.current;
    const state = baseline.current;
    const snapshot = current.current;
    if (JSON.stringify(snapshot) === JSON.stringify(state.values)) return state.version;
    // Every request writes one snapshot. The returned version is used by the next save.
    const next = async () => {
      setSaving(true);
      setError(undefined);
      try {
        const data = await apiRequest<Submission>(`/submissions/${submission.id}`, {
          method: "PATCH", body: { version: state.version, ...updatePayload(snapshot, revision) },
        });
        const confirmed = valuesFor(data);
        baseline.current = { values: confirmed, version: data.version };
        setSaved(confirmed);
        if (current.current === snapshot) {
          current.current = confirmed;
          setValues(confirmed);
        }
        return data.version;
      } catch (error) {
        setError(apiErrorMessage(error));
        if (error instanceof ApiRequestError && error.status === 409) setConflict(true);
        if (error instanceof ApiRequestError && [401, 403, 404].includes(error.status)) setAccessLost(true);
        throw error;
      } finally {
        setSaving(false);
      }
    };
    const pending = next();
    saveInProgress.current = pending;
    try { return await pending; }
    finally { if (saveInProgress.current === pending) saveInProgress.current = null; }
  }, [revision, submission.id]);

  useEffect(() => {
    if (!dirty || conflict || accessLost || error) return;
    const timer = setTimeout(() => { void save().catch(() => undefined); }, 1500);
    return () => clearTimeout(timer);
  }, [accessLost, conflict, dirty, error, save, values]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (JSON.stringify(current.current) === JSON.stringify(baseline.current.values)) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const navigate = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.origin !== window.location.origin || link.pathname === window.location.pathname) return;
      if (JSON.stringify(current.current) !== JSON.stringify(baseline.current.values) &&
          !window.confirm("You have unsaved changes. Leave this draft?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);

  return { values, change, saved, save, saving, error, conflict, accessLost, dirty };
}
