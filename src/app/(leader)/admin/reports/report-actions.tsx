"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { ActionError, AdminForm, useAdminAction } from "../actions";
import { audience, type Visibility } from "./report-display";

type Option = { id: string; name: string };
export function CreateReportForm({ cohorts, semesters, sessions, session, cohortId, sessionMode }: {
  cohorts: Array<Option & { semesterId: string }>;
  semesters: Option[];
  sessions: Option[];
  session?: Option;
  cohortId?: string;
  sessionMode: boolean;
}) {
  const { pending, error, run } = useAdminAction();
  const [kind, setKind] = useState<"GENERAL" | "SESSION">(session || sessionMode ? "SESSION" : "GENERAL");
  const [cohort, setCohort] = useState(cohortId ?? "");
  const scoped = cohorts.find(({ id }) => id === cohort);
  const cohortAllowed = kind === "SESSION" || !!scoped;
  const [visibility, setVisibility] = useState<Visibility>("LEADERS");
  return (
    <AdminForm pending={pending} button="Create report draft" onSubmit={async (form) => {
      const value = (key: string) => String(form.get(key) ?? "").trim();
      const scope = kind === "SESSION" ? { sessionId: session?.id ?? value("sessionId") }
        : { cohortId: cohort || undefined, semesterId: scoped?.semesterId ?? (value("semesterId") || undefined) };
      const result = await run<{ id: string; draft: { revisionId: string } }>("/admin/reports", {
        kind, visibility, ...scope, title: value("title"), summary: value("summary"), contentJson: { type: "doc", content: [] },
      }, "POST");
      if (result) window.location.assign(`/admin/reports/${result.id}/revisions/${result.draft.revisionId}`);
    }}>
      {session ? <p className="font-semibold">Session report · {session.name}</p> : (
        <label className="ui-field__label grid gap-1">Report kind
          <select className="ui-control" value={kind} onChange={(event) => {
            const next = event.currentTarget.value as typeof kind;
            setKind(next);
            if (next === "GENERAL" && !scoped && visibility === "COHORT") setVisibility("LEADERS");
          }}>
            <option value="GENERAL">General report</option>
            {sessions.length > 0 && <option value="SESSION">Session report</option>}
          </select>
        </label>
      )}
      {kind === "SESSION" && !session && <label className="ui-field__label grid gap-1">Session
        <select className="ui-control" name="sessionId" required defaultValue="">
          <option value="">Select session</option>
          {sessions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {kind === "GENERAL" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="ui-field__label grid gap-1">Cohort (optional)
            <select className="ui-control" value={cohort} onChange={(event) => {
              setCohort(event.currentTarget.value);
              if (!event.currentTarget.value && visibility === "COHORT") setVisibility("LEADERS");
            }}>
              <option value="">No cohort</option>
              {cohorts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="ui-field__label grid gap-1">Semester (optional)
            <select key={scoped?.id ?? "any"} className="ui-control" name="semesterId" disabled={!!scoped} defaultValue={scoped?.semesterId ?? ""}>
              <option value="">No semester</option>
              {semesters.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
      )}
      <label className="ui-field__label grid gap-1">Publication audience
        <select className="ui-control" value={visibility} onChange={(event) => setVisibility(event.currentTarget.value as Visibility)}>
          <option value="LEADERS">{audience.LEADERS}</option><option value="CLUB">{audience.CLUB}</option>
          {cohortAllowed && <option value="COHORT">{audience.COHORT}</option>}
        </select>
      </label>
      <p className="text-sm text-muted">Scope is set when the report is created. Drafts are visible to leaders.</p>
      <TextField label="Report title" name="title" maxLength={120} required />
      <TextArea label="Summary" name="summary" rows={3} maxLength={2000} required />
      <ActionError error={error} />
    </AdminForm>
  );
}

export function ChangeReportAudience({ id, version, initial, cohort }: {
  id: string; version: number; initial: Visibility; cohort: boolean;
}) {
  const { pending, error, run } = useAdminAction();
  const [next, setNext] = useState(initial);
  return (
    <div className="grid gap-2">
      <label className="ui-field__label grid gap-1">Publication audience
        <select className="ui-control" value={next} onChange={(event) => setNext(event.currentTarget.value as Visibility)}>
          <option value="LEADERS">{audience.LEADERS}</option><option value="CLUB">{audience.CLUB}</option>
          {cohort && <option value="COHORT">{audience.COHORT}</option>}
        </select>
      </label>
      <div><Dialog trigger={<Button variant="outline" disabled={next === initial}>Change audience</Button>}
        title="Change report audience?"
        description={next === "CLUB" ? "The published report will be available to all active club members."
          : next === "COHORT" ? "The published report will be available to eligible members of this cohort."
            : "The report will be visible only to leaders."}
        actions={<Button pending={pending} pendingLabel="Saving…" onClick={async () => {
          const result = await run(`/admin/reports/${id}`, { version, visibility: next }, "PATCH");
          if (result) window.location.reload();
        }}>Confirm audience</Button>}>
        <ActionError error={error} />
      </Dialog></div>
    </div>
  );
}

export function CreateReportRevision({ reportId }: { reportId: string }) {
  const { pending, error, run } = useAdminAction();
  return (
    <Dialog trigger={<Button>Create draft revision</Button>} title="Create draft revision?"
      description="Copy the latest available published revision into a draft."
      actions={<Button pending={pending} pendingLabel="Creating draft…" onClick={async () => {
        const result = await run<{ revisionId: string }>(`/admin/reports/${reportId}/draft`, {}, "POST");
        if (result) window.location.assign(`/admin/reports/${reportId}/revisions/${result.revisionId}`);
      }}>Confirm create draft</Button>}>
      <ActionError error={error} />
    </Dialog>
  );
}
