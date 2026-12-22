import { RichDocumentView } from "@/components/ui/rich-document";
import { WorkspaceTime } from "../learning";
import { CopyInput } from "./copy-input";
import { deliverableLabels, kindLabels, languageLabels, type Revision } from "./work-types";

export function AssignmentFacts({ revision, due, allowLate, attempts, maximum }: {
  revision: Revision;
  due: string | null;
  allowLate: boolean;
  attempts: number;
  maximum: number | null;
}) {
  return (
    <dl className="m-0 grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="font-semibold">Assignment type</dt><dd>{kindLabels[revision.kind]}</dd></div>
      <div><dt className="font-semibold">Maximum score</dt><dd>{revision.maxScore} points</dd></div>
      <div><dt className="font-semibold">Deadline</dt><dd>{due ? <WorkspaceTime value={due} /> : "No deadline"}</dd>
        {due && <dd className="text-muted">{allowLate ? "Late submissions allowed" : "Submissions close at the deadline"}</dd>}
      </div>
      <div><dt className="font-semibold">Submitted attempts</dt><dd>{attempts}{maximum !== null && ` of ${maximum}`}</dd></div>
    </dl>
  );
}

export function AssignmentContent({ revision, headingLevel = 2 }: { revision: Revision; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="grid min-w-0 gap-5">
      <section className="grid gap-3"><Heading>Instructions</Heading><RichDocumentView document={revision.instructionsJson} /></section>
      <section className="grid gap-2">
        <Heading>Required deliverables</Heading>
        <ul className="m-0 list-disc pl-5">
          {revision.requiredDeliverables.map((kind) => <li key={kind}>{deliverableLabels[kind]}</li>)}
        </ul>
        {!!revision.allowedLanguages.length && <p className="text-sm text-muted">Languages: {revision.allowedLanguages.map((key) => languageLabels[key]).join(", ")}</p>}
      </section>
      {!!revision.rubricJson?.criteria.length && (
        <section className="grid gap-3"><Heading>Rubric</Heading><ul className="m-0 grid list-none gap-3 p-0">
          {revision.rubricJson.criteria.map((item, index) => <li key={index} className="border-t border-border pt-2">
            <p className="font-semibold">{item.title}{item.maxPoints !== undefined && ` · ${item.maxPoints} points`}</p><p>{item.description}</p>
          </li>)}
        </ul></section>
      )}
      {!!revision.publicExamples.length && (
        <section className="grid min-w-0 gap-3"><Heading>Public examples</Heading>
          {revision.publicExamples.map((example, index) => <details key={index} className="min-w-0 rounded-lg bg-sage p-3">
            <summary className="cursor-pointer font-semibold">{example.label ?? `Example ${index + 1}`}</summary>
            <p className="mt-3 text-sm font-semibold">Input</p>
            <pre className="overflow-x-auto"><code>{example.input}</code></pre>
            <CopyInput input={example.input} />
            <p className="mt-3 text-sm font-semibold">Expected output</p>
            <pre className="overflow-x-auto"><code>{example.expectedOutput}</code></pre>
          </details>)}
        </section>
      )}
    </div>
  );
}
