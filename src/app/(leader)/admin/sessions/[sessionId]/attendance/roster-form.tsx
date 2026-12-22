"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import type { recordAttendance, roster } from "@/server/modules/reports/attendance";
import { ActionError, useAdminAction } from "../../../actions";

type Student = Awaited<ReturnType<typeof roster>>["data"][number];
type RecordEntry = Awaited<ReturnType<typeof recordAttendance>>[number];
type Status = RecordEntry["status"];
type Change = { status: Status | ""; note: string };
const labels = { PRESENT: "Present", ABSENT: "Absent", EXCUSED: "Excused", LATE: "Late" } as const;

function current(student: Student): Change {
  return { status: student.attendance?.status ?? "", note: student.attendance?.note ?? "" };
}

export function AttendanceRoster({ sessionId, initial }: { sessionId: string; initial: Student[] }) {
  const [students, setStudents] = useState(initial);
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState<string>();
  const [invalid, setInvalid] = useState<string>();
  const { pending, error, run } = useAdminAction();
  const updates = students.flatMap((student) => {
    const change = changes[student.userId];
    const saved = current(student);
    return student.eligible && change && (change.status !== saved.status || change.note.trim() !== saved.note.trim())
      ? [{ userId: student.userId, ...change, note: change.note.trim() || null, version: student.attendance?.version }] : [];
  });
  const recorded = students.filter((student) => student.attendance).length;
  useUnsavedNavigation(updates.length > 0, "Leave attendance with unsaved changes?");

  function edit(student: Student, fields: Partial<Change>) {
    setInvalid(undefined);
    setMessage(undefined);
    setChanges((items) => ({
      ...items, [student.userId]: { ...(items[student.userId] ?? current(student)), ...fields },
    }));
  }

  async function save() {
    if (updates.some((item) => !item.status)) {
      setInvalid("Choose an attendance status for each student with a changed note.");
      return;
    }
    const result = await run<RecordEntry[]>(`/admin/sessions/${sessionId}/attendance`, { records: updates }, "PUT");
    if (!result) return;
    const confirmed = new Map(result.map((item) => [item.userId, item]));
    setStudents((items) => items.map((student) => ({ ...student, attendance: confirmed.get(student.userId) ?? student.attendance })));
    setChanges({});
    setSelected([]);
    setMessage(`Attendance saved for ${result.length} ${result.length === 1 ? "student" : "students"}.`);
  }

  if (!students.length) return <p className="text-muted">No eligible enrolments or attendance records on this page.</p>;
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm text-muted">{recorded} of {students.length} roster rows on this page recorded</p>
        <Button variant="outline" disabled={!selected.length || pending} onClick={() => {
          setInvalid(undefined);
          setMessage(undefined);
          setChanges((items) => {
            const next = { ...items };
            for (const student of students) {
              if (student.eligible && selected.includes(student.userId)) {
                next[student.userId] = { ...(items[student.userId] ?? current(student)), status: "PRESENT" };
              }
            }
            return next;
          });
        }}>Mark selected present</Button>
        <Button disabled={!updates.length} pending={pending} pendingLabel="Saving attendance…" onClick={save}>Save attendance</Button>
      </div>
      {updates.length > 0 && <p role="status" className="text-sm text-muted">{updates.length} unsaved attendance {updates.length === 1 ? "change" : "changes"}</p>}
      {message && <p role="status" className="text-sm text-primary">{message}</p>}
      {invalid && <p role="alert" className="ui-field__error">{invalid}</p>}
      <ActionError error={error} />
      <ul className="m-0 grid list-none gap-2 p-0" aria-label="Session roster">
        {students.map((student) => {
          const name = student.displayName ?? "Unnamed member";
          const editing = changes[student.userId] ?? current(student);
          return (
            <li key={student.userId} className="grid min-w-0 grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
              <label className="flex items-start gap-2 font-semibold">
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary" aria-label={`Select ${name}`}
                  checked={selected.includes(student.userId)} disabled={!student.eligible || pending}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected((items) => checked ? [...items, student.userId] : items.filter((id) => id !== student.userId));
                  }} />
                <span className="min-w-0">{name}{!student.eligible && <span className="block text-sm text-muted">Historical record</span>}</span>
              </label>
              <div className="grid min-w-0 gap-3">
                <label className="ui-field__label grid gap-1">Attendance status
                  <select className="ui-control" value={editing.status} aria-label={`Attendance status for ${name}`}
                    disabled={!student.eligible || pending} onChange={(event) => edit(student, { status: event.currentTarget.value as Status | "" })}>
                    {!student.attendance && <option value="">Unrecorded</option>}
                    {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <details>
                  <summary className="w-fit cursor-pointer font-semibold">{editing.note.trim() ? "Attendance note" : "Add note (optional)"}</summary>
                  <textarea aria-label={`Attendance note for ${name}`} className="ui-control mt-2" rows={2} maxLength={1000}
                    value={editing.note} readOnly={!student.eligible || pending} onChange={(event) => edit(student, { note: event.currentTarget.value })} />
                </details>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
