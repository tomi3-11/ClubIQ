"use client";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Dialog } from "@/components/ui/overlays";
import { ActionError, AdminForm, useAdminAction } from "../../actions";

export function InviteForm() {
  const { pending, error, run } = useAdminAction();
  return (
    <Dialog trigger={<Button>Invite member</Button>} title="Invite member"
      description="Send an invitation to a personal email address. Club membership and cohort enrolment are separate.">
      <AdminForm pending={pending} button="Create invitation" onSubmit={async (form) => {
        const result = await run("/admin/member-invites", { email: String(form.get("email") ?? "").trim() }, "POST");
        if (result) window.location.assign("/admin/members/invites");
      }}>
        <TextField name="email" type="email" autoComplete="off" label="Personal email" required maxLength={254} />
        <ActionError error={error} />
      </AdminForm>
    </Dialog>
  );
}
