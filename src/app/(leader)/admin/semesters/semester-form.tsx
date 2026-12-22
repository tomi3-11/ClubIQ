"use client";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import type { listSemesters } from "@/server/modules/admissions/cohorts";
import { ActionError, AdminForm, useAdminAction } from "../actions";

type Semester = Awaited<ReturnType<typeof listSemesters>>["data"][number];
const next = { PLANNED: "ACTIVE", ACTIVE: "COMPLETED", COMPLETED: "ARCHIVED", ARCHIVED: undefined } as const;

export function SemesterEditor({ semester }: { semester?: Semester }) {
  const { pending, error, run } = useAdminAction();
  const label = semester ? "Edit semester" : "Create semester";
  const nextStatus = semester ? next[semester.status] : undefined;

  async function submit(data: FormData) {
    const value = (field: string) => String(data.get(field) ?? "").trim();
    const status = value("status");
    const result = await run(
      semester ? `/admin/semesters/${semester.id}` : "/admin/semesters",
      { name: value("name"), slug: value("slug"), startDate: value("startDate"), endDate: value("endDate"),
        ...(semester ? { version: semester.version, status } : {}) },
      semester ? "PATCH" : "POST",
    );
    if (result) window.location.assign("/admin/semesters");
  }
  return (
    <Dialog trigger={<Button variant={semester ? "outline" : "primary"}>{label}</Button>}
      title={label} description="Enter the semester dates and the slug used to identify it.">
      <AdminForm pending={pending} button={semester ? "Save semester" : "Create semester"} onSubmit={submit}>
        <TextField label="Semester name" name="name" required minLength={2} maxLength={120} defaultValue={semester?.name} />
        <TextField label="Slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          help="Use lowercase letters, numbers, and hyphens." defaultValue={semester?.slug} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Start date" name="startDate" type="date" required defaultValue={semester?.startDate} />
          <TextField label="End date" name="endDate" type="date" required defaultValue={semester?.endDate} />
        </div>
        {semester && <label className="ui-field__label grid gap-1">Semester status
          <select name="status" className="ui-control" defaultValue={semester.status}>
            <option value={semester.status}>Keep {semester.status.toLowerCase()}</option>
            {nextStatus && <option value={nextStatus}>Change to {nextStatus.toLowerCase()}</option>}
          </select>
        </label>}
      </AdminForm>
      <ActionError error={error} />
    </Dialog>
  );
}
