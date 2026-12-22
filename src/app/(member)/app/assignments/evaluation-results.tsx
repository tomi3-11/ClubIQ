"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { WorkspaceTime } from "../learning";
import type { Evaluation, EvaluationEntry } from "./work-types";
import { ApiRequestError, apiErrorMessage, apiRequest } from "@/shared/api-request";

const labels = { QUEUED: "Queued", RUNNING: "Running", COMPLETED: "Completed", FAILED: "Evaluation unavailable", CANCELLED: "Cancelled" } as const;
const cases = {
  PENDING: "Queued", DISPATCHING: "Starting", SUBMITTED: "Running", PASSED: "Passed", WRONG_ANSWER: "Incorrect output",
  COMPILE_ERROR: "Compilation error", RUNTIME_ERROR: "Runtime error", TIME_LIMIT: "Time limit exceeded",
  MEMORY_LIMIT: "Memory limit exceeded", OUTPUT_LIMIT: "Output limit exceeded", SYSTEM_ERROR: "Service error",
} as const;
const active = (evaluation: EvaluationEntry) => evaluation.state === "QUEUED" || evaluation.state === "RUNNING";

export function initialRun(entry: EvaluationEntry): Evaluation {
  return { ...entry, cases: [], hidden: { total: 0, passed: 0, systemsFailed: 0 } };
}

export function EvaluationHistory({ initial, entries, canAdvance, submitted = false }: {
  initial?: Evaluation;
  entries: EvaluationEntry[];
  canAdvance: boolean;
  submitted?: boolean;
}) {
  const [selected, setSelected] = useState(initial?.id ?? entries[0]?.id);
  const entry = entries.find((item) => item.id === selected);
  const current = useMemo(() => selected === initial?.id ? initial : entry && initialRun(entry), [entry, initial, selected]);
  return (
    <section className="grid min-w-0 gap-3" aria-label="Evaluation results">
      {entries.length > 1 && (
        <label className="ui-field__label">Run history
          <select className="ui-control mt-1" value={selected ?? ""} onChange={(event) => setSelected(event.target.value)}>
            {entries.map((run) => <option key={run.id} value={run.id}>
              {run.kind === "FINAL" ? "Final evaluation" : "Practice run"} · {new Date(run.createdAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT
            </option>)}
          </select>
        </label>
      )}
      {current ? <EvaluationResult key={current.id} initial={current} canAdvance={canAdvance} load={current !== initial}
        submitted={submitted} />
        : <p className="text-muted">No evaluation results yet.</p>}
    </section>
  );
}

function EvaluationResult({ initial, canAdvance, load, submitted }: {
  initial: Evaluation; canAdvance: boolean; load: boolean; submitted: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const request = useRef<AbortController | null>(null);
  const retryAt = useRef(0);
  const running = active(result);
  const id = initial.id;

  const refresh = useCallback(async (advance: boolean) => {
    if (request.current || Date.now() < retryAt.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError(undefined);
    try {
      const updated = await apiRequest<Evaluation>(`/evaluations/${id}${advance ? "/refresh" : ""}`, {
        method: advance ? "POST" : "GET", signal: controller.signal,
      });
      setResult(updated);
      if (submitted && running && updated.kind === "FINAL" && !active(updated)) router.refresh();
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ApiRequestError && error.retryAfter) retryAt.current = Date.now() + error.retryAfter * 1000;
        setError(apiErrorMessage(error));
        if (error instanceof ApiRequestError && [401, 403, 404].includes(error.status)) {
          retryAt.current = Infinity;
          setBlocked(true);
        }
      }
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }, [id, router, running, submitted]);

  useEffect(() => {
    if (!running && !load) return;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    let disposed = false;
    function schedule() {
      clearTimeout(timer);
      if (disposed || document.hidden || attempts >= (running ? 16 : 1) || !Number.isFinite(retryAt.current)) return;
      const delay = Math.max(1000 * Math.min(2 ** attempts, 8), retryAt.current - Date.now());
      timer = setTimeout(async () => {
        attempts += 1;
        await refresh(running && canAdvance);
        schedule();
      }, delay);
    }
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      disposed = true;
      clearTimeout(timer);
      request.current?.abort();
      request.current = null;
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [canAdvance, load, refresh, running]);

  if (blocked) return <p role="alert" className="ui-field__error">This evaluation is unavailable to your account.</p>;

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="font-semibold">{labels[result.state]}</p>
        {(running || load) && <Button variant="outline" pending={pending} pendingLabel="Checking…" onClick={() => refresh(running && canAdvance)}>Check status</Button>}
      </div>
      {result.state === "FAILED" && <p>The evaluation service couldn’t complete this run.
        {result.kind === "FINAL" && " Your submission is saved."}</p>}
      {error && <p role="alert" className="ui-field__error">{error}</p>}
      {result.completedAt && <p className="text-sm text-muted"><WorkspaceTime value={result.completedAt} /></p>}
      {result.kind === "FINAL" && result.hidden.total > 0 && (
        <p className="text-sm">{result.hidden.passed} of {result.hidden.total} hidden cases passed
          {result.hidden.systemsFailed > 0 && ` · ${result.hidden.systemsFailed} service failures`}</p>
      )}
      {!!result.cases.length && (
        <ul className="m-0 grid min-w-0 list-none gap-3 p-0">
          {result.cases.map((item) => (
            <li key={item.index} className="grid min-w-0 gap-2 rounded-lg border border-border p-3">
              <p className="font-semibold">{item.label ?? (item.type === "CUSTOM" ? "Custom input" : `Sample ${item.index}`)}</p>
              <p className="text-sm">{item.type === "CUSTOM" && item.state === "PASSED" ? "Executed" : cases[item.state]}
                {item.cpuMs !== null && ` · ${item.cpuMs} ms`}{item.memoryKib !== null && ` · ${item.memoryKib} KiB`}</p>
              {item.stdout !== null && <div className="min-w-0"><p className="text-sm font-semibold">Output</p>
                <pre className="max-h-56 overflow-auto rounded bg-sage p-2"><code>{item.stdout}</code></pre>
              </div>}
              {item.stderr && <div className="min-w-0"><p className="text-sm font-semibold">Diagnostic</p>
                <pre className="max-h-56 overflow-auto rounded bg-sage p-2"><code>{item.stderr}</code></pre>
              </div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
