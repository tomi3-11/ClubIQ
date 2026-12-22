import type { getRevision } from "@/server/modules/curriculum/roadmaps";

export type Revision = Awaited<ReturnType<typeof getRevision>>;
export type Template = { id: string; title: string; description: string; objectives: string; day: string; duration: string };
export type Resource = { id: string; title: string; url: string };
export type Week = { id: string; title: string; phase: string; milestone: string; objectives: string; resources: Resource[]; templates: Template[] };
export type Draft = { title: string; summary: string; prerequisites: string; weeks: Week[] };
const lines = (value: string) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

export function fromRevision(revision: Revision): Draft {
  return {
    title: revision.title, summary: revision.summary, prerequisites: revision.prerequisites.join("\n"),
    weeks: revision.weeks.map((week) => ({
      id: week.id, title: week.title, phase: week.phase ?? "", milestone: week.milestone ?? "", objectives: week.objectives.join("\n"),
      resources: week.resources.map((resource, index) => ({ ...resource, id: `${week.id}-resource-${index}` })),
      templates: week.templates.map((template) => ({
        id: template.id, title: template.title, description: template.description, objectives: template.objectives.join("\n"),
        day: template.suggestedWeekday?.toString() ?? "", duration: template.suggestedDurationMinutes?.toString() ?? "",
      })),
    })),
  };
}

export function revisionPayload(draft: Draft) {
  return {
    title: draft.title.trim(), summary: draft.summary.trim(), prerequisites: lines(draft.prerequisites),
    weeks: draft.weeks.map((week, index) => ({
      weekNumber: index + 1, title: week.title.trim(), phase: week.phase.trim() || null,
      milestone: week.milestone.trim() || null, objectives: lines(week.objectives),
      resources: week.resources.map(({ title, url }) => ({ title: title.trim(), url: url.trim() })),
      templates: week.templates.map((item, position) => ({
        position: position + 1, title: item.title.trim(), description: item.description.trim(), objectives: lines(item.objectives),
        suggestedWeekday: item.day ? Number(item.day) : null, suggestedDurationMinutes: item.duration ? Number(item.duration) : null,
      })),
    })),
  };
}

export function previewWeeks(draft: Draft) {
  return draft.weeks.map((week, index) => ({
    ...week, weekNumber: index + 1, objectives: lines(week.objectives),
    templates: week.templates.map((template) => ({ ...template, objectives: lines(template.objectives) })),
  }));
}

function validObjectives(items: string[]) {
  return items.length <= 15 && items.every((item) => item.length <= 400);
}

export function draftError(payload: ReturnType<typeof revisionPayload>) {
  if (!payload.title || !payload.summary) return "Enter a roadmap title and summary.";
  if (!validObjectives(payload.prerequisites)) return "Use up to 15 prerequisites of at most 400 characters each.";
  for (const week of payload.weeks) {
    if (!week.title) return `Enter a title for week ${week.weekNumber}.`;
    if (!validObjectives(week.objectives)) return `Week ${week.weekNumber} allows up to 15 objectives of at most 400 characters each.`;
    for (const resource of week.resources) {
      const url = URL.parse(resource.url);
      if (!resource.title || url?.protocol !== "https:" || url.username || url.password) {
        return `Enter a resource title and an HTTPS link in week ${week.weekNumber}.`;
      }
    }
    for (const template of week.templates) {
      if (!template.title || !template.description || !validObjectives(template.objectives)) {
        return `Check template ${template.position} in week ${week.weekNumber}. It needs a title, description, and at most 15 objectives of up to 400 characters each.`;
      }
      if (template.suggestedDurationMinutes !== null && (!Number.isInteger(template.suggestedDurationMinutes)
          || template.suggestedDurationMinutes < 1 || template.suggestedDurationMinutes > 1440)) {
        return `Enter a whole-minute duration from 1 to 1440 for template ${template.position} in week ${week.weekNumber}.`;
      }
    }
  }
}

export function canPublish(payload: ReturnType<typeof revisionPayload>) {
  return payload.weeks.length > 0 && payload.weeks.some((week) => week.templates.length > 0) &&
    payload.weeks.every((week) => week.objectives.length > 0 && week.templates.every((item) => item.objectives.length > 0));
}

export function moveItem<T>(list: T[], from: number, to: number) {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
