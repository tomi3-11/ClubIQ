"use client";

import { LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { readSuite } from "@/server/modules/evaluation/test-cases";
import { Button } from "@/components/ui/button";
import { Select, TextArea, TextField } from "@/components/ui/fields";
import { useUnsavedNavigation } from "@/components/ui/use-unsaved-navigation";
import { ActionError, useAdminAction } from "../actions";
import { panel } from "@/app/(member)/app/presentation";

type Suite = Awaited<ReturnType<typeof readSuite>>;
type TestCase = Suite["cases"][number];
const size = (value: string) => new TextEncoder().encode(value).byteLength;
const percent = new Intl.NumberFormat("en-KE", { style: "percent", maximumFractionDigits: 1 });

export function TestSuiteEditor({ initial, revisionId, editable }: { initial: Suite; revisionId: string; editable: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [cases, setCases] = useState(initial.cases);
  const [validity, setValidity] = useState("");
  const [notice, setNotice] = useState("");
  const { pending, error, run } = useAdminAction();
  const dirty = JSON.stringify(cases) !== JSON.stringify(saved.cases);
  useUnsavedNavigation(dirty, "Leave this page and discard unsaved test cases?");
  const total = cases.reduce((sum, item) => sum + item.weight, 0);

  function move(index: number, direction: 1 | -1) {
    const newCases = [...cases];
    [newCases[index], newCases[index + direction]] = [newCases[index + direction], newCases[index]];
    setCases(newCases);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setValidity("");
    if (cases.some(({ weight }) => !Number.isInteger(weight) || weight < 1 || weight > 10_000)) {
      setValidity("Each case needs a whole-number weight from 1 to 10,000.");
      return;
    }
    if (cases.some((item) => [item.input, item.expectedOutput].some((value) => size(value) > 16_384 || value.includes("\0")))) {
      setValidity("Input and expected output must each fit within 16 KiB and contain no null characters.");
      return;
    }
    const updated = await run<Suite>(`/admin/assignment-revisions/${revisionId}/test-cases`, {
      version: saved.version,
      cases: cases.map(({ input, expectedOutput, label, visibility, weight }) => ({
        input, expectedOutput, visibility, weight, ...(label?.trim() ? { label: label.trim() } : {}),
      })),
    }, "PUT");
    if (updated) {
      setSaved(updated);
      setCases(updated.cases);
      setNotice("Test suite saved.");
    }
  }

  return <form noValidate onSubmit={save} className="grid min-w-0 gap-4">
    <p>{cases.length} of 20 cases · Total weight {total}</p>
    {!cases.length && <p className="text-muted">No test cases have been saved.</p>}
    {cases.map((item, index) => {
      const hidden = item.visibility === "HIDDEN";
      function edit(values: Partial<TestCase>) {
        setCases(cases.map((row) => row.id === item.id ? { ...row, ...values } : row));
      }
      return <details key={item.id} className={panel} open={index === cases.length - 1 || undefined}>
        <summary className="cursor-pointer break-words font-semibold">
          {hidden && <LockKeyhole aria-hidden="true" size={16} className="me-1 inline-block" />}
          {index + 1}. {item.label || (hidden ? "Hidden test" : "Public sample")} · {hidden ? "Hidden" : "Sample"} · {total > 0 ? percent.format(item.weight / total) : "0%"}
        </summary>
        <fieldset className="mt-3 grid min-w-0 gap-4" disabled={!editable || pending}>
          <legend className="sr-only">Test case {index + 1}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Label (optional)" maxLength={120} value={item.label ?? ""}
              onChange={(event) => edit({ label: event.currentTarget.value })} />
            <Select label="Visibility" value={item.visibility}
              onChange={(event) => edit({ visibility: event.currentTarget.value as TestCase["visibility"] })}>
              <option value="SAMPLE">Sample · visible to students</option><option value="HIDDEN">Hidden · leaders only</option>
            </Select>
          </div>
          <TextField label="Weight" type="number" min={1} max={10000} required value={item.weight || ""}
            onChange={(event) => edit({ weight: Number(event.currentTarget.value) })} />
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            <TextArea label="Input (stdin)" className="font-mono" maxLength={16_384} rows={5} spellCheck={false}
              value={item.input} onChange={(event) => edit({ input: event.currentTarget.value })} />
            <TextArea label="Expected output" className="font-mono" maxLength={16_384} rows={5} spellCheck={false}
              value={item.expectedOutput} onChange={(event) => edit({ expectedOutput: event.currentTarget.value })} />
          </div>
          {editable && <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!index} onClick={() => move(index, -1)} aria-label={`Move case ${index + 1} up`}>Move up</Button>
            <Button variant="outline" disabled={index === cases.length - 1} onClick={() => move(index, 1)}
              aria-label={`Move case ${index + 1} down`}>Move down</Button>
            <Button variant="outline" onClick={() => setCases(cases.filter((row) => row.id !== item.id))}
              aria-label={`Delete case ${index + 1}`}>Delete case</Button>
          </div>}
        </fieldset>
      </details>;
    })}
    {editable && <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={pending || cases.length >= 20} onClick={() => setCases([...cases, {
          id: crypto.randomUUID(), position: cases.length + 1, visibility: cases.some((item) => item.visibility === "SAMPLE") ? "HIDDEN" : "SAMPLE",
          label: null, input: "", expectedOutput: "", weight: 1,
        }])}>Add case</Button>
        <Button type="submit" pending={pending} pendingLabel="Saving…" disabled={!dirty || !!error?.stale}>Save test suite</Button>
      </div>
      <p role="status">{dirty ? "Unsaved changes" : notice}</p>
      {validity && <p role="alert" className="ui-field__error">{validity}</p>}
      <ActionError error={error} />
    </>}
    {!editable && <p>Test cases are read-only. An eligible assignment revision draft can contain an editable copy.</p>}
  </form>;
}
