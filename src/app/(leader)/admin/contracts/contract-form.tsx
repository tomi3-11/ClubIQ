"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { getContract } from "@/server/modules/partners/registry";
import { Button } from "@/components/ui/button";
import { Select, TextArea, TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { ActionError, AdminForm, useAdminAction } from "../actions";
import { contractStatuses } from "../partners/partner-options";

export type ContractOwner = { userId: string; displayName: string };
type Contract = Awaited<ReturnType<typeof getContract>>;

export function ContractForm({ partnerId, contract, owners, verifyHref }: {
  partnerId: string; contract?: Contract; owners: ContractOwner[]; verifyHref?: string;
}) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  const [open, setOpen] = useState(false);
  const [dateError, setDateError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(data: FormData) {
    setDateError("");
    const field = (name: string) => String(data.get(name) ?? "").trim() || null;
    const effectiveOn = field("effectiveOn");
    const expiresOn = field("expiresOn");
    if (effectiveOn && expiresOn && expiresOn < effectiveOn) {
      setDateError("The expiry date must be on or after the effective date.");
      return;
    }
    const status = field("status");
    const ownerUserId = field("ownerUserId");
    const existing = contract ? { version: contract.version } : {};
    const result = await run<Contract>(contract ? `/admin/contracts/${contract.id}` : `/admin/partners/${partnerId}/contracts`, {
      title: field("title"), description: field("description"), effectiveOn, expiresOn, renewalNote: field("renewalNote"),
      ...(!contract || contract.status !== status ? { status } : {}),
      ...(!contract || contract.ownerUserId !== ownerUserId ? { ownerUserId } : {}),
      ...existing,
    }, contract ? "PATCH" : "POST");
    if (!result) return;
    setOpen(false);
    if (contract) {
      setSaved(true);
      router.refresh();
    } else router.push(`/admin/contracts/${result.id}`);
  }

  const label = contract ? "Edit contract" : "Add contract";
  const inactiveOwner = contract?.ownerUserId && !owners.some((owner) => owner.userId === contract.ownerUserId);
  return <div className="grid gap-2">
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); setDateError(""); setSaved(false); }}
      title={label} trigger={<Button variant={contract ? "outline" : "primary"}>{label}</Button>}
      description="Record the contract details. PDF documents are added to the saved contract.">
      <AdminForm pending={pending} button="Save contract" onSubmit={submit}>
        <TextField label="Contract title" name="title" minLength={2} maxLength={180} required defaultValue={contract?.title} />
        <TextArea label="Description" name="description" maxLength={2000} rows={3} defaultValue={contract?.description ?? ""} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Effective date" name="effectiveOn" type="date" defaultValue={contract?.effectiveOn ?? ""} />
          <TextField label="Expiry date" name="expiresOn" type="date" defaultValue={contract?.expiresOn ?? ""} error={dateError || undefined} />
        </div>
        <Select label="Status" name="status" defaultValue={contract?.status ?? "DRAFT"}>
          {contractStatuses.map((status) => <option key={status} value={status}>{status[0]}{status.slice(1).toLowerCase()}</option>)}
        </Select>
        <Select label="Contract owner" name="ownerUserId" defaultValue={contract?.ownerUserId ?? ""}>
          <option value="">Unassigned</option>
          {inactiveOwner && <option value={contract.ownerUserId!}>Current owner unavailable in this list</option>}
          {owners.map((owner) => <option key={owner.userId} value={owner.userId}>{owner.displayName}</option>)}
        </Select>
        <TextArea label="Renewal note" name="renewalNote" maxLength={2000} rows={3} defaultValue={contract?.renewalNote ?? ""} />
        <ActionError error={error} verifyHref={verifyHref} />
      </AdminForm>
    </Dialog>
    {saved && <p role="status" className="text-sm">Contract saved.</p>}
  </div>;
}
