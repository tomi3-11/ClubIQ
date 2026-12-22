"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { createPartner, getPartner } from "@/server/modules/partners/registry";
import { Button, ButtonLink } from "@/components/ui/button";
import { Select, TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { eatDateTimeInput, eatDateTimeValue } from "@/shared/eat-datetime";
import { ActionError, AdminForm, useAdminAction } from "../actions";
import { partnerStatuses } from "./partner-options";

export function PartnerForm({ partner }: { partner?: Awaited<ReturnType<typeof getPartner>> }) {
  const router = useRouter();
  const { error, pending, run } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [duplicate, setDuplicate] = useState<string>();
  const [saved, setSaved] = useState(false);
  const label = partner ? "Edit partner" : "Add partner";
  const initialStart = partner?.relationshipStartedAt;

  async function submit(data: FormData) {
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const date = field("relationshipStartedAt");
    let possibleDuplicate = false;
    const base = "/admin/partners";
    const result = await run<Awaited<ReturnType<typeof createPartner>>["data"]>(
      partner ? `${base}/${partner.id}` : base, {
        name: field("name"), organisationType: field("organisationType") || null, websiteUrl: field("websiteUrl") || null,
        contactName: field("contactName") || null, contactEmail: field("contactEmail") || null, notes: field("notes") || null,
        status: field("status"),
        ...(date ? { relationshipStartedAt: eatDateTimeValue(date, initialStart ?? undefined) }
          : initialStart ? { relationshipStartedAt: null } : {}),
        ...(partner ? { version: partner.version } : {}),
      }, partner ? "PATCH" : "POST", undefined, (meta) => { possibleDuplicate = meta?.possibleDuplicate === true; });
    if (!result) return;
    const path = `${base}/${result.id}`;
    if (possibleDuplicate) {
      setDuplicate(path);
      router.refresh();
    } else if (partner) {
      setSaved(true);
      setOpen(false);
      router.refresh();
    } else {
      setOpen(false);
      router.push(path);
    }
  }

  return <div className="grid gap-2">
    <Dialog open={open} onOpenChange={(next) => {
      if (next) { setDuplicate(undefined); setSaved(false); }
      setOpen(next);
    }} trigger={<Button variant={partner ? "outline" : "primary"}>{label}</Button>}
      title={label} description="Partner records and contact details are private to leaders.">
      {duplicate ? <div className="grid gap-3">
        <p role="status">Partner saved. Another current partner has the same name.</p>
        <ButtonLink href={duplicate} onClick={() => setOpen(false)}>Open saved partner</ButtonLink>
      </div> : <AdminForm pending={pending} button="Save partner" onSubmit={submit}>
        <TextField label="Partner name" name="name" required minLength={2} maxLength={180} defaultValue={partner?.name} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Organisation type" name="organisationType" maxLength={120} defaultValue={partner?.organisationType ?? ""} />
          <Select label="Status" name="status" defaultValue={partner?.status ?? "PROSPECT"}>
            {partnerStatuses.map((status) => <option key={status} value={status}>{status[0]}{status.slice(1).toLowerCase()}</option>)}
          </Select>
        </div>
        <TextField label="Website (HTTPS)" name="websiteUrl" type="url" maxLength={1024} defaultValue={partner?.websiteUrl ?? ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Contact name" name="contactName" maxLength={120} defaultValue={partner?.contactName ?? ""} />
          <TextField label="Contact email" name="contactEmail" type="email" maxLength={254} defaultValue={partner?.contactEmail ?? ""} />
        </div>
        <TextField label="Relationship since (EAT)" name="relationshipStartedAt" type="datetime-local" step={1}
          defaultValue={initialStart ? eatDateTimeInput(initialStart) : ""} help="When a partner becomes active, the start date defaults to today." />
        <TextArea label="Notes" name="notes" rows={4} maxLength={3000} defaultValue={partner?.notes ?? ""} />
        <ActionError error={error} />
      </AdminForm>}
    </Dialog>
    {saved && <p role="status" className="text-sm">Partner saved.</p>}
  </div>;
}
