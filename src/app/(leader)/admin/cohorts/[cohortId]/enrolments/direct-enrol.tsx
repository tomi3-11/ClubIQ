"use client";

import { TextArea } from "@/components/ui/fields";
import { ActionError, AdminForm, useAdminAction } from "../../../actions";

export function DirectEnrol({ cohortId, members }: { cohortId: string; members: Array<{ id: string; label: string }> }) {
  const { pending, error, run } = useAdminAction();
  return (
    <AdminForm pending={pending} button="Enrol member" onSubmit={async (form) => {
      const userId = String(form.get("userId"));
      const note = String(form.get("note") ?? "").trim();
      const result = await run(`/admin/cohorts/${cohortId}/enrolments`, { userId, ...(note ? { note } : {}) }, "POST");
      if (result) window.location.assign(`/admin/cohorts/${cohortId}/enrolments`);
    }}>
      <label className="ui-field__label grid min-w-0 gap-1">Verified member
        <select className="ui-control min-w-0" name="userId" required defaultValue="">
          <option value="">Choose a member</option>
          {members.map((member) => <option key={member.id} value={member.id}>{member.label}</option>)}
        </select>
      </label>
      <TextArea name="note" label="Internal note (optional)" maxLength={1000} rows={3} />
      <ActionError error={error} />
    </AdminForm>
  );
}
