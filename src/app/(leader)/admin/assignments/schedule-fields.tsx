"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { getAssignment } from "@/server/modules/assignments/service";
import { TextField } from "@/components/ui/fields";
import { eatDateTimeInput, eatDateTimeValue } from "@/shared/eat-datetime";
import { ActionError, AdminForm, useAdminAction } from "../actions";

type Schedule = Pick<Awaited<ReturnType<typeof getAssignment>>, "publishAt" | "dueAt" | "allowLate" | "maxAttempts">;

export function ScheduleFields({ initial, released }: { initial?: Schedule; released?: boolean }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Release (EAT)" name="publishAt" type="datetime-local" step={1} required={released}
        defaultValue={initial?.publishAt ? eatDateTimeInput(initial.publishAt) : ""}
        help={released ? "The assignment remains hidden until its release time and session publication." :
          "Leave blank to release on publication once the session is visible."} />
      <TextField label="Deadline (EAT)" name="dueAt" type="datetime-local" step={1}
        defaultValue={initial?.dueAt ? eatDateTimeInput(initial.dueAt) : ""} help="Leave blank for no deadline." />
    </div>
    <TextField label="Maximum attempts" name="maxAttempts" type="number" min={1} max={1000}
      defaultValue={initial?.maxAttempts ?? ""} help="Leave blank for no assignment-specific cap." />
    <label className="ui-field__label flex min-h-11 items-center gap-2">
      <input type="checkbox" name="allowLate" defaultChecked={initial?.allowLate ?? false} /> Allow late submissions
    </label>
  </>;
}

export function readSchedule(data: FormData, initial?: Schedule) {
  const date = (name: "publishAt" | "dueAt") => {
    const value = String(data.get(name) ?? "");
    return value ? eatDateTimeValue(value, initial?.[name] ?? undefined) : null;
  };
  const attempts = data.get("maxAttempts");
  return { publishAt: date("publishAt"), dueAt: date("dueAt"), allowLate: data.has("allowLate"),
    maxAttempts: attempts ? Number(attempts) : null };
}

export function EditSchedule({ assignment }: { assignment: Awaited<ReturnType<typeof getAssignment>> }) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const [saved, setSaved] = useState(false);
  async function submit(data: FormData) {
    setSaved(false);
    if (await run(`/admin/assignments/${assignment.id}`, { ...readSchedule(data, assignment), version: assignment.version }, "PATCH")) {
      setSaved(true);
      router.refresh();
    }
  }
  return <>
    <AdminForm pending={pending} button="Save schedule" onSubmit={submit}>
      <ScheduleFields initial={assignment} released={!!assignment.currentRevisionId} />
      <ActionError error={error} />
    </AdminForm>
    {saved && <p role="status">Schedule saved.</p>}
  </>;
}
