"use client";

import { Copy } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ReadingDialog } from "../reading-dialog";
import styles from "./partners.module.css";

function Draft({ opening }: { opening: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");

  async function copy() {
    const draft = field.current;
    if (!draft) return;
    if (!draft.value.trim()) {
      draft.focus();
      setStatus("Write a proposal before copying.");
      return;
    }
    try {
      await navigator.clipboard.writeText(draft.value);
      setStatus("Proposal copied.");
    } catch {
      draft.focus();
      draft.select();
      setStatus("Text selected. Use your device’s Copy command.");
    }
  }

  return (
    <div className={styles.draft}>
      <label>
        Your proposal
        <textarea ref={field} rows={9} onChange={() => setStatus("")}
          defaultValue={`Hello App Factory team,\n\n${opening}\n\nI can offer [time or resources] on [dates].\n\nCould we discuss how this fits the programme?`} />
      </label>
      <div className="ui-actions">
        <Button pill onClick={copy}><Copy size={16} aria-hidden="true" />Copy proposal</Button>
        <span role="status">{status}</span>
      </div>
    </div>
  );
}

export function Proposal({ action, topic, opening, primary = false }: {
  action: string;
  topic: string;
  opening: string;
  primary?: boolean;
}) {
  return (
    <ReadingDialog trigger={action} triggerClass={primary ? styles.primary : styles.link}
      label={topic} title="Draft a proposal"
      description="Edit and copy your draft before closing. ClubIQ doesn’t send or save it.">
      <Draft opening={opening} />
    </ReadingDialog>
  );
}
