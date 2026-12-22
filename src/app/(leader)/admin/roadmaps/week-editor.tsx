"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { moveItem, type Template, type Week } from "./revision-draft";

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function WeekEditor({ week, onChange }: { week: Week; onChange: (change: Partial<Week>) => void }) {
  const dragged = useRef<number | null>(null);
  function editTemplate(id: string, change: Partial<Template>) {
    onChange({ templates: week.templates.map((item) => item.id === id ? { ...item, ...change } : item) });
  }
  return (
    <div className="grid min-w-0 gap-5">
      <TextField label="Week title" required maxLength={120} value={week.title}
        onChange={(event) => onChange({ title: event.currentTarget.value })} />
      <TextField label="Phase (optional)" maxLength={120} value={week.phase}
        onChange={(event) => onChange({ phase: event.currentTarget.value })} />
      <TextField label="Milestone (optional)" maxLength={400} value={week.milestone}
        onChange={(event) => onChange({ milestone: event.currentTarget.value })} />
      <TextArea label="Week objectives" help="One objective per line" rows={4} value={week.objectives}
        onChange={(event) => onChange({ objectives: event.currentTarget.value })} />
      <section className="grid min-w-0 gap-3">
        <h3>Resources</h3>
        {week.resources.map((resource, index) => (
          <div key={resource.id} className="grid min-w-0 gap-2 rounded-lg border border-border p-3">
            <TextField label={`Resource ${index + 1} title`} maxLength={120} required value={resource.title}
              onChange={(event) => {
                const title = event.currentTarget.value;
                onChange({ resources: week.resources.map((item) => item.id === resource.id ? { ...item, title } : item) });
              }} />
            <TextField label={`Resource ${index + 1} HTTPS URL`} type="url" maxLength={500} required value={resource.url}
              onChange={(event) => {
                const url = event.currentTarget.value;
                onChange({ resources: week.resources.map((item) => item.id === resource.id ? { ...item, url } : item) });
              }} />
            <Button variant="ghost" className="w-fit" onClick={() => onChange({ resources: week.resources.filter((item) => item.id !== resource.id) })}>
              Remove resource {index + 1}
            </Button>
          </div>
        ))}
        {week.resources.length < 15 && <Button variant="outline" className="w-fit"
          onClick={() => onChange({ resources: [...week.resources, { id: crypto.randomUUID(), title: "", url: "" }] })}>Add resource</Button>}
      </section>
      <section className="grid min-w-0 gap-3">
        <h3>Session templates</h3>
        {week.templates.map((template, index) => (
          <div key={template.id} className="grid min-w-0 gap-3 rounded-lg border border-border p-3"
            onDragOver={(event) => { if (dragged.current !== null) event.preventDefault(); }}
            onDrop={(event) => {
              if (dragged.current === null) return;
              event.preventDefault();
              onChange({ templates: moveItem(week.templates, dragged.current, index) });
              dragged.current = null;
            }}>
            <div className="flex flex-wrap items-center gap-2">
              <span draggable className="cursor-grab font-semibold" onDragEnd={() => { dragged.current = null; }}
                onDragStart={(event) => { dragged.current = index; event.dataTransfer.setData("text/plain", String(index)); }}>
                Template {index + 1}
              </span>
              <Button variant="ghost" aria-label={`Move template ${index + 1} up`} disabled={index === 0}
                onClick={() => onChange({ templates: moveItem(week.templates, index, index - 1) })}>Up</Button>
              <Button variant="ghost" aria-label={`Move template ${index + 1} down`} disabled={index === week.templates.length - 1}
                onClick={() => onChange({ templates: moveItem(week.templates, index, index + 1) })}>Down</Button>
            </div>
            <TextField label={`Template ${index + 1} title`} required maxLength={120} value={template.title}
              onChange={(event) => editTemplate(template.id, { title: event.currentTarget.value })} />
            <TextArea label={`Template ${index + 1} description`} required maxLength={4000} rows={3} value={template.description}
              onChange={(event) => editTemplate(template.id, { description: event.currentTarget.value })} />
            <TextArea label={`Template ${index + 1} objectives`} help="One objective per line" rows={3} value={template.objectives}
              onChange={(event) => editTemplate(template.id, { objectives: event.currentTarget.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="ui-field__label grid gap-1">{`Template ${index + 1} suggested weekday`}
                <select value={template.day} className="ui-control"
                  onChange={(event) => editTemplate(template.id, { day: event.currentTarget.value })}>
                  <option value="">Any day</option>
                  {weekdays.map((day, position) => <option key={day} value={String(position + 1)}>{day}</option>)}
                </select>
              </label>
              <TextField label={`Template ${index + 1} suggested minutes`} type="number" min={1} max={1440} step={1}
                value={template.duration} onChange={(event) => editTemplate(template.id, { duration: event.currentTarget.value })} />
            </div>
            <Button variant="ghost" className="w-fit" onClick={() => {
              if (!template.title || window.confirm(`Remove template “${template.title}” from this draft?`)) {
                onChange({ templates: week.templates.filter((item) => item.id !== template.id) });
              }
            }}>Remove template {index + 1}</Button>
          </div>
        ))}
        {week.templates.length < 12 && <Button variant="outline" className="w-fit" onClick={() => onChange({
          templates: [...week.templates, { id: crypto.randomUUID(), title: "", description: "", objectives: "", day: "", duration: "" }],
        })}>Add session template</Button>}
      </section>
    </div>
  );
}
