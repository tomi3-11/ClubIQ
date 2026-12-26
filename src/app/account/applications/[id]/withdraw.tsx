"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { accountMutation } from "../../mutation";

export function WithdrawApplication({ id, version }: { id: string; version: number }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function withdraw() {
    setPending(true);
    setError(undefined);
    const result = await accountMutation(`/api/v1/me/applications/${id}/withdraw`, { version }, "POST");
    if (result.data) {
      window.location.reload();
      return;
    }
    setError(result.error?.message);
    setPending(false);
  }

  if (!confirm) return <Button variant="outline" onClick={() => setConfirm(true)}>Withdraw application</Button>;

  return (
    <div className="grid gap-3">
      <p>Withdraw this application? A withdrawn application can’t be resubmitted.</p>
      {error && <p role="alert" className="ui-field__error">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <Button variant="danger" pending={pending} pendingLabel="Withdrawing…" onClick={withdraw}>Confirm withdrawal</Button>
        <Button variant="outline" disabled={pending} onClick={() => { setConfirm(false); setError(undefined); }}>Keep application</Button>
      </div>
    </div>
  );
}
