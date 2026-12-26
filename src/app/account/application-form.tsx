"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import type { ApiErrorBody } from "@/shared/contracts/api";
import { applicationsHref } from "./links";
import { accountMutation } from "./mutation";

type Fields = { fullName: string; programmeOfStudy: string; yearOfStudy?: number | null; motivation?: string };
type Target = { cohortId: string } | { applicationId: string; version: number; asMember: boolean };

export function ApplicationForm({ target, initial, noticeVersion }: { target: Target; initial: Fields; noticeVersion: string }) {
  const creating = "cohortId" in target;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Omit<ApiErrorBody["error"], "requestId">>();
  const latest = useRef<{ payload: string; key: string } | null>(null);
  const errorFor = (name: string) => error?.fieldErrors?.[name]?.join(" ");
  const confirmationErrorId = useId();
  const privacyErrorId = useId();
  const confirmationError = errorFor("personalEmailConfirmed");
  const privacyError = errorFor("privacyNoticeVersion");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const year = field("yearOfStudy");
    const payload = {
      fullName: field("fullName"), programmeOfStudy: field("programmeOfStudy"),
      yearOfStudy: year ? Number(year) : creating ? undefined : null,
      motivation: field("motivation"), personalEmailConfirmed: form.has("personalEmailConfirmed"),
      privacyNoticeVersion: form.has("privacyNoticeVersion") ? noticeVersion : undefined,
      version: creating ? undefined : target.version,
    };
    setPending(true);
    setError(undefined);
    if (creating) {
      const serialized = JSON.stringify(payload);
      if (latest.current?.payload !== serialized) latest.current = { payload: serialized, key: crypto.randomUUID() };
    }
    const result = await accountMutation<{ id: string }>(
      creating ? `/api/v1/cohorts/${target.cohortId}/applications` : `/api/v1/me/applications/${target.applicationId}`,
      payload, creating ? "POST" : "PATCH", creating ? latest.current?.key : undefined,
    );
    if (result.data) {
      if (creating) window.location.assign(applicationsHref({ id: result.data.id }));
      else window.location.reload();
      return;
    }
    setError(result.error);
    setPending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      <fieldset disabled={pending} className="m-0 grid min-w-0 gap-4 border-0 p-0">
        <TextField name="fullName" label="Full name" autoComplete="name" required minLength={2} maxLength={100}
          defaultValue={initial.fullName} error={errorFor("fullName")} />
        <TextField name="programmeOfStudy" label="Programme of study" required minLength={2} maxLength={120}
          defaultValue={initial.programmeOfStudy} error={errorFor("programmeOfStudy")} />
        <TextField name="yearOfStudy" label="Year of study (optional)" type="number" min={1} max={8} step={1}
          defaultValue={initial.yearOfStudy ?? ""} error={errorFor("yearOfStudy")} />
        <TextArea name="motivation" label="Motivation" help="Tell us why you’d like to join in 20 to 2,000 characters."
          required minLength={20} maxLength={2000} rows={5} defaultValue={initial.motivation} error={errorFor("motivation")} />
        <label className="flex min-h-11 items-start gap-3">
          <input name="personalEmailConfirmed" type="checkbox" required className="mt-1 size-4 shrink-0 accent-primary"
            aria-invalid={confirmationError ? true : undefined} aria-describedby={confirmationError ? confirmationErrorId : undefined} />
          <span>I confirm that my verified email is a personal email address.</span>
        </label>
        {confirmationError && <p id={confirmationErrorId} role="alert" className="ui-field__error">{confirmationError}</p>}
        <p className="text-sm text-muted">
          Read the <a href="/privacy" target="_blank" rel="noreferrer" className="underline">privacy notice (opens in a new tab)</a>.
        </p>
        <label className="flex min-h-11 items-start gap-3">
          <input name="privacyNoticeVersion" type="checkbox" required className="mt-1 size-4 shrink-0 accent-primary"
            aria-invalid={privacyError ? true : undefined} aria-describedby={privacyError ? privacyErrorId : undefined} />
          <span>I acknowledge the privacy notice, version {noticeVersion}.</span>
        </label>
        {privacyError && <p id={privacyErrorId} role="alert" className="ui-field__error">{privacyError}</p>}
      </fieldset>
      {error && (
        <div role="alert" className="grid gap-2">
          <p className="ui-field__error">{error.message}</p>
          {error.code === "CONFLICT" && (
            <a className="w-fit underline" href={applicationsHref(creating ? {} : { id: target.applicationId, asMember: target.asMember })}>
              {creating ? "Check my applications" : "Reload application"}
            </a>
          )}
        </div>
      )}
      <Button type="submit" pending={pending} pendingLabel={creating ? "Submitting…" : "Saving…"}>
        {creating ? "Submit application" : "Save changes"}
      </Button>
    </form>
  );
}
