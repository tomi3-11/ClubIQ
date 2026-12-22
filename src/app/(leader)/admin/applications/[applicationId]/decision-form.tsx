"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { TextArea } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { ActionError, useAdminAction } from "../../actions";

export function DecisionForm({ id, version, canApprove }: { id: string; version: number; canApprove: boolean }) {
  const { pending, error, run } = useAdminAction();
  const [decision, setDecision] = useState<"APPROVE" | "REJECT">();
  const [reviewerNote, setReviewerNote] = useState("");
  const [publicDecisionMessage, setPublicDecisionMessage] = useState("");
  const request = useRef<{ key: string; body: string } | null>(null);

  async function confirm() {
    if (!decision) return;
    const body = { decision, version, reviewerNote: reviewerNote.trim() || undefined,
      publicDecisionMessage: publicDecisionMessage.trim() || undefined };
    const snapshot = JSON.stringify(body);
    if (request.current?.body !== snapshot) request.current = { key: crypto.randomUUID(), body: snapshot };
    const result = await run(`/admin/applications/${id}/decision`, body, "POST", request.current.key);
    if (result) window.location.reload();
  }

  return (
    <div className="grid gap-4">
      <TextArea label="Internal reviewer note" help="Only leaders can see this note." rows={4} maxLength={2000}
        value={reviewerNote} disabled={pending} onChange={(event) => setReviewerNote(event.currentTarget.value)} />
      <TextArea label="Message to applicant (optional)" help="The applicant will see this message in their account." rows={4} maxLength={2000}
        value={publicDecisionMessage} disabled={pending} onChange={(event) => setPublicDecisionMessage(event.currentTarget.value)} />
      <div className="flex flex-wrap gap-3">
        <Dialog open={decision === "APPROVE"} onOpenChange={(open) => setDecision(open ? "APPROVE" : undefined)}
          trigger={<Button disabled={!canApprove || pending}>Approve</Button>} title="Approve application?"
          description="Approval grants active club membership and a cohort enrolment, subject to eligibility and available capacity."
          actions={<Button pending={pending} pendingLabel="Approving…" onClick={confirm}>Confirm approval</Button>}>
          <ActionError error={error} />
        </Dialog>
        <Dialog open={decision === "REJECT"} onOpenChange={(open) => setDecision(open ? "REJECT" : undefined)}
          trigger={<Button variant="outline" disabled={pending}>Reject</Button>} title="Reject application?"
          description="The applicant will see the rejection and any public message. This decision grants no cohort enrolment."
          actions={<Button variant="danger" pending={pending} pendingLabel="Rejecting…" onClick={confirm}>Confirm rejection</Button>}>
          <ActionError error={error} />
        </Dialog>
      </div>
      {!decision && <ActionError error={error} />}
    </div>
  );
}
