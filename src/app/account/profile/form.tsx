"use client";

import { CircleCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import type { ApiErrorBody } from "@/shared/contracts/api";
import { profileHref } from "../links";
import { accountMutation } from "../mutation";

type Profile = { displayName: string | null; version: number };

export function ProfileForm({ displayName, version, asMember }: Profile & { asMember: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Profile>();
  const [draft, setDraft] = useState<{ name: string; version: number }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Omit<ApiErrorBody["error"], "requestId">>();
  const current = saved && saved.version >= version ? saved : { displayName, version };
  const name = draft?.name ?? current.displayName ?? "";
  const dirty = name.trim() !== (current.displayName ?? "").trim();
  const invalid = !!draft && name.trim().length < 2;
  const conflict = error?.code === "CONFLICT" || (dirty && draft?.version !== current.version);
  useUnsavedNavigation(dirty, "Discard your unsaved display name?");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !dirty || invalid || conflict) return;
    setPending(true);
    setError(undefined);
    const result = await accountMutation<{ user: Profile }>(
      "/api/v1/me", { displayName: name.trim(), version: current.version }, "PATCH",
    );
    if (result.data) {
      setSaved(result.data.user);
      setDraft(undefined);
      router.refresh();
    } else {
      setError(result.error);
    }
    setPending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="grid min-w-0 gap-5">
      <TextField className="min-w-0" label="Display name" name="displayName" autoComplete="name" value={name}
        minLength={2} maxLength={100} required disabled={pending}
        help="This is the name people see in ClubIQ."
        onChange={event => {
          const value = event.currentTarget.value;
          setDraft(value === (current.displayName ?? "") ? undefined : {
            name: value, version: draft?.version ?? current.version,
          });
          if (!conflict) setError(undefined);
        }} error={invalid ? "Use at least 2 characters." : error?.fieldErrors?.displayName?.join(" ")} />
      {conflict ? <div className="grid justify-items-start gap-1 text-sm">
        <p role="alert" className="ui-field__error">Your profile changed elsewhere. Copy your edits before reloading.</p>
        <a href={profileHref(asMember)} className="underline">Reload profile</a>
      </div> : error && <p role="alert" className="ui-field__error">{error.message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" pending={pending} pendingLabel="Saving…" disabled={!dirty || conflict || invalid}>
          Save display name
        </Button>
        {draft && <Button variant="ghost" disabled={pending} onClick={() => {
          setDraft(undefined);
          setError(undefined);
          if (conflict) router.refresh();
        }}>Cancel</Button>}
        {!draft && saved && saved.version === current.version && <p role="status" className="flex items-center gap-2 text-sm text-success">
          <CircleCheck size={16} aria-hidden />Display name saved.
        </p>}
      </div>
    </form>
  );
}
