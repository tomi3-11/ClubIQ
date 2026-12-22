import { ArrowUpRight, ChevronDown } from "lucide-react";

export type RoadmapWeek = {
  id: string;
  weekNumber: number;
  title: string;
  phase?: string | null;
  milestone?: string | null;
  objectives: string[];
  templates: Array<{ id: string; title: string; description: string; objectives?: string[] }>;
  resources: Array<{ title: string; url: string }>;
};

function resourceUrl(value: string) {
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
}

export function RoadmapWeeks({ weeks, showTemplateObjectives = false, programme = false }: {
  weeks: RoadmapWeek[]; showTemplateObjectives?: boolean; programme?: boolean;
}) {
  return (
    <>
      {weeks.map((week, index) => (
        <details key={week.id} id={`week-${week.weekNumber}`} open={index === 0}
          className="group min-w-0 scroll-mt-4 rounded-editorial-card border border-border bg-surface">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-editorial-card p-4 [&::-webkit-details-marker]:hidden">
            <span className="mono-label shrink-0 text-muted">W{String(week.weekNumber).padStart(2, "0")}</span>
            <span className="grid min-w-0 flex-1 gap-1 wrap-anywhere font-semibold">
              <span>{week.title || "Untitled week"}</span>
              {week.milestone && <span className="w-fit rounded-full bg-accent px-3 py-1 text-xs text-ink">{week.milestone}</span>}
            </span>
            <ChevronDown size={19} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
          </summary>
          <div className="grid gap-4 rounded-b-editorial-card bg-sage p-5">
            {!!week.objectives.length && <div><h3>Objectives</h3><ul className="m-0 list-disc pl-5">
              {week.objectives.map((objective, index) => <li key={index}>{objective}</li>)}
            </ul></div>}
            {!!week.templates.length && (
              <div className="grid gap-2">
                <h3>{programme ? "Session plan" : "Session topics"}</h3>
                <ul className="m-0 grid list-none gap-3 p-0">
                  {week.templates.map((template) => <li key={template.id} className="grid gap-3">
                    {!programme && <p className="font-semibold">{template.title || "Untitled template"}</p>}
                    {programme ? template.description.split("\n\n").map((section, index) => {
                      const [heading, ...body] = section.split("\n");
                      return body.length > 0
                        ? <div key={index} className="grid gap-1">
                          <h4 className="font-semibold">{heading}</h4>
                          <p className="whitespace-pre-line text-muted">{body.join("\n")}</p>
                        </div>
                        : <p key={index} className="text-muted">{heading}</p>;
                    }) : <p className="whitespace-pre-wrap text-muted">{template.description}</p>}
                    {showTemplateObjectives && !!template.objectives?.length && <ul className="m-0 list-disc pl-5">
                      {template.objectives.map((item, index) => <li key={index}>{item}</li>)}
                    </ul>}
                  </li>)}
                </ul>
              </div>
            )}
            {!!week.resources.length && <div><h3>Resources</h3><ul className="m-0 list-none p-0">
              {week.resources.map((resource, index) => {
                const href = resourceUrl(resource.url);
                return <li key={index}>{href ? <a href={href} rel="external noreferrer" className="inline-flex min-h-11 items-center gap-1 underline">
                  {resource.title || href} <ArrowUpRight size={16} aria-hidden="true" />
                </a> : <p className="text-muted">{resource.title || "Untitled resource"}</p>}</li>;
              })}
            </ul></div>}
          </div>
        </details>
      ))}
    </>
  );
}
