"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { apiErrorMessage, apiRequest, ApiRequestError } from "@/shared/api-request";

export function useAdminAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; verify: boolean; stale: boolean }>();
  const lock = useRef(false);

  async function run<T>(path: string, body: object, method: "POST" | "PATCH" | "PUT", key?: string,
    onMeta?: (meta?: Record<string, unknown>) => void) {
    if (lock.current) return undefined;
    lock.current = true;
    setPending(true);
    setError(undefined);
    try {
      return await apiRequest<T>(path, { body, method, key, onMeta });
    } catch (error) {
      setError({
        message: apiErrorMessage(error),
        verify: error instanceof ApiRequestError && error.status === 403 && error.message.startsWith("Verify your personal email"),
        stale: error instanceof ApiRequestError && error.status === 409 && error.message.startsWith("The record changed."),
      });
      return undefined;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return { pending, error, run };
}

export function ActionError({ error, verifyHref }: { error: ReturnType<typeof useAdminAction>["error"]; verifyHref?: string }) {
  if (!error) return null;
  return (
    <div className="grid justify-items-start gap-2">
      <p role="alert" className="ui-field__error">{error.message}</p>
      {error.verify && verifyHref && <ButtonLink href={verifyHref} variant="outline">Verify your email</ButtonLink>}
      {error.stale && <Button variant="outline" onClick={() => window.location.reload()}>Reload record</Button>}
    </div>
  );
}

export function ConfirmMutation({ label, description, path, body, method = "POST", danger, reason, verifyHref, nextLocation }: {
  label: string; description: string; path: string; body: Record<string, unknown>;
  method?: "POST" | "PATCH"; danger?: boolean; reason?: boolean; verifyHref?: string; nextLocation?: string;
}) {
  const { pending, error, run } = useAdminAction();
  const [note, setNote] = useState("");
  async function submit() {
    const result = await run(path, reason ? { ...body, reason: note.trim() } : body, method);
    if (result !== undefined) {
      if (nextLocation) window.location.assign(nextLocation);
      else window.location.reload();
    }
  }
  return (
    <Dialog trigger={<Button variant="outline">{label}</Button>} title={label + "?"} description={description}
      actions={<Button variant={danger ? "danger" : "primary"} pending={pending} pendingLabel="Saving…"
        disabled={reason && !note.trim()} onClick={submit}>Confirm {label.toLowerCase()}</Button>}>
      {reason && <label className="ui-field__label grid gap-1">Reason
        <textarea className="ui-control" value={note} maxLength={1000} rows={4} required
          disabled={pending} onChange={(event) => setNote(event.currentTarget.value)} />
      </label>}
      <ActionError error={error} verifyHref={verifyHref} />
    </Dialog>
  );
}

export function AdminForm({ children, pending, button, onSubmit }: {
  children: ReactNode; pending: boolean; button: string; onSubmit: (data: FormData) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) onSubmit(new FormData(event.currentTarget));
  }
  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <fieldset disabled={pending} className="m-0 grid min-w-0 gap-4 border-0 p-0">{children}</fieldset>
      <div><Button type="submit" pending={pending} pendingLabel="Saving…">{button}</Button></div>
    </form>
  );
}
