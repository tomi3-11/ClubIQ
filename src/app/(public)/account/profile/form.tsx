"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import type { ApiErrorBody } from "@/shared/contracts/api";
import { accountMutation } from "../mutation";

export function ProfileForm({ displayName, version }: { displayName: string | null; version: number }) {
  const [currentVersion, setVersion] = useState(version);
  const [name, setName] = useState(displayName ?? "");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<Omit<ApiErrorBody["error"], "requestId">>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(undefined);
    setSaved(false);
    const result = await accountMutation<{ user: { displayName: string; version: number } }>(
      "/api/v1/me", { displayName: name.trim(), version: currentVersion }, "PATCH",
    );
    if (result.data) {
      setName(result.data.user.displayName);
      setVersion(result.data.user.version);
      setSaved(true);
    } else {
      setError(result.error);
    }
    setPending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="grid max-w-md justify-items-start gap-4">
      <TextField className="min-w-0" label="Display name" name="displayName" autoComplete="name" value={name}
        minLength={2} maxLength={100} required disabled={pending} onChange={(event) => {
          setName(event.currentTarget.value);
          setSaved(false);
        }} error={error?.fieldErrors?.displayName?.join(" ")} />
      <Button type="submit" pending={pending} pendingLabel="Saving…">Save display name</Button>
      {saved && <p role="status" className="text-sm text-primary">Display name saved.</p>}
      {error && <p role="alert" className="ui-field__error">{error.message}</p>}
      {error?.code === "CONFLICT" && <a href="/account/profile" className="underline">Reload profile</a>}
    </form>
  );
}
