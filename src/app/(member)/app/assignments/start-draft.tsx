"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlays";
import { languageLabels, type Language, type Submission } from "./work-types";
import { apiErrorMessage, apiRequest } from "@/shared/api-request";

export function StartDraft({ assignmentId, languages = [], refreshRevision = false }: {
  assignmentId: string; languages?: Language[]; refreshRevision?: boolean;
}) {
  const [language, setLanguage] = useState<Language | undefined>(languages[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function start() {
    setPending(true);
    setError(undefined);
    try {
      const draft = await apiRequest<Submission>(`/assignments/${assignmentId}/submissions`, {
        method: "POST", body: refreshRevision ? { refreshRevision: true } : { language },
      });
      window.location.assign(`/app/assignments/${assignmentId}/work/${draft.id}`);
    } catch (error) {
      setError(apiErrorMessage(error));
      setPending(false);
    }
  }
  const button = <Button pending={pending} pendingLabel="Opening draft…" onClick={start}>{refreshRevision ? "Update draft revision" : "Start draft"}</Button>;
  return (
    <div className="grid justify-items-start gap-3">
      {!refreshRevision && !!languages.length && (
        <label className="ui-field__label">Language
          <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} disabled={pending} className="ui-control mt-1">
            {languages.map((item) => <option key={item} value={item}>{languageLabels[item]}</option>)}
          </select>
        </label>
      )}
      {refreshRevision ? (
        <Dialog trigger={<Button>Update draft revision</Button>} title="Update draft revision?"
          description="ClubIQ keeps compatible fields and removes deliverables the new revision no longer accepts." actions={button}>
          {error && <p role="alert" className="ui-field__error">{error}</p>}
        </Dialog>
      ) : button}
      {!refreshRevision && error && <p role="alert" className="ui-field__error">{error}</p>}
    </div>
  );
}
