"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { eatDateTimeInput, eatDateTimeValue } from "@/shared/eat-datetime";
import type { getCohort, listSemesters } from "@/server/modules/admissions/cohorts";
import { ActionError, AdminForm, useAdminAction } from "../actions";

type Cohort = Awaited<ReturnType<typeof getCohort>>;
type Semester = Pick<Awaited<ReturnType<typeof listSemesters>>["data"][number], "id" | "name">;
const dateFields = [
  { name: "startsAt", label: "Cohort starts (EAT)" },
  { name: "endsAt", label: "Cohort ends (EAT)" },
  { name: "registrationOpensAt", label: "Registration opens (EAT)" },
  { name: "registrationClosesAt", label: "Registration closes (EAT)" },
] as const;

export function CohortForm({ cohort, semesters }: { cohort?: Cohort; semesters: Semester[] }) {
  const { pending, error, run } = useAdminAction();
  const [dateError, setDateError] = useState<string>();

  async function submit(data: FormData) {
    setDateError(undefined);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    function instant(name: typeof dateFields[number]["name"]) {
      return eatDateTimeValue(value(name), cohort?.[name] ?? undefined);
    }
    const dates = {
      startsAt: instant("startsAt"), endsAt: instant("endsAt"),
      registrationOpensAt: instant("registrationOpensAt"), registrationClosesAt: instant("registrationClosesAt"),
    };
    const registrationEnabled = data.has("registrationEnabled");
    const { registrationOpensAt: opens, registrationClosesAt: closes } = dates;
    if ((value("registrationOpensAt") && !opens) || (value("registrationClosesAt") && !closes) ||
      Boolean(opens) !== Boolean(closes) || (registrationEnabled && !opens)) {
      setDateError("Set both opening and closing dates before enabling registration.");
      return;
    }
    if (!dates.startsAt || !dates.endsAt || dates.startsAt > dates.endsAt ||
      (opens && closes && (opens >= closes || closes > dates.endsAt))) {
      setDateError("Check the date order. Registration must close on or before the cohort ends.");
      return;
    }
    const result = await run<{ id: string }>(cohort ? `/admin/cohorts/${cohort.id}` : "/admin/cohorts", {
      ...dates, registrationOpensAt: opens ?? null, registrationClosesAt: closes ?? null,
      semesterId: value("semesterId"), name: value("name"), description: value("description"),
      ...(cohort?.publishedAt ? {} : { slug: value("slug") }),
      registrationEnabled,
      capacity: value("capacity") ? Number(value("capacity")) : null,
      ...(cohort ? { version: cohort.version } : {}),
    }, cohort ? "PATCH" : "POST");
    if (result) window.location.assign(`/admin/cohorts/${result.id}`);
  }

  return (
    <AdminForm pending={pending} button={cohort ? "Save cohort" : "Save draft cohort"} onSubmit={submit}>
      <label className="ui-field__label grid gap-1">Semester
        <select name="semesterId" className="ui-control" required defaultValue={cohort?.semesterId ?? ""}>
          <option value="">Select a semester</option>
          {semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <TextField label="Cohort name" name="name" required minLength={2} maxLength={120} defaultValue={cohort?.name} />
      <TextField label="Public slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
        defaultValue={cohort?.slug} readOnly={!!cohort?.publishedAt}
        help={cohort?.publishedAt ? "Published registration links use this slug." : "Use lowercase letters, numbers, and hyphens."} />
      <TextArea label="Public description" name="description" required maxLength={4000} rows={4} defaultValue={cohort?.description} />
      <div className="grid gap-3 lg:grid-cols-2">
        {dateFields.map(({ name, label }) => {
          const date = cohort?.[name];
          return <TextField key={name} label={label} type="datetime-local" name={name} step={1}
            required={name === "startsAt" || name === "endsAt"} defaultValue={date ? eatDateTimeInput(date) : undefined} />;
        })}
      </div>
      <TextField label="Capacity (optional)" name="capacity" type="number" min={1} max={2147483647} step={1}
        defaultValue={cohort?.capacity ?? ""} help="Leave blank for unlimited active enrolments." />
      <label className="flex items-start gap-2">
        <input type="checkbox" name="registrationEnabled" className="mt-1 size-4 accent-primary" defaultChecked={cohort?.registrationEnabled} />
        Allow applications during the registration window
      </label>
      {dateError && <p role="alert" className="ui-field__error">{dateError}</p>}
      <ActionError error={error} />
    </AdminForm>
  );
}

export function RegistrationLink({ slug }: { slug: string }) {
  const [message, setMessage] = useState<string>();
  const path = `/register/${slug}`;
  return (
    <div className="grid justify-items-start gap-2">
      <Link href={path} className="underline">View public registration</Link>
      <Button variant="outline" onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
          setMessage("Registration link copied.");
        } catch {
          setMessage("Copy the link from the public registration page.");
        }
      }}>Copy registration link</Button>
      {message && <p role="status" className="text-sm text-muted">{message}</p>}
    </div>
  );
}
