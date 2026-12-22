"use client";

import { useRouter } from "next/navigation";
import { ActionError, AdminForm, useAdminAction } from "../actions";
import { Select, TextField } from "@/components/ui/fields";
import type { createAssignment } from "@/server/modules/assignments/service";
import { readSchedule, ScheduleFields } from "./schedule-fields";

export function CreateAssignment({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  async function submit(data: FormData) {
    const kind = data.get("kind");
    const created = await run<Awaited<ReturnType<typeof createAssignment>>>(`/admin/sessions/${sessionId}/assignments`, {
      title: data.get("title"), ...readSchedule(data),
      revision: {
        kind, instructionsJson: { type: "doc", content: [] }, maxScore: Number(data.get("maxScore")),
        allowedLanguages: kind === "CODE" ? ["javascript"] : [],
        requiredDeliverables: kind === "CODE" ? ["code"] : ["text"],
      },
    }, "POST");
    if (created) router.push(`/admin/assignments/${created.id}/revisions/${created.draft.id}`);
  }
  return <AdminForm pending={pending} button="Create draft" onSubmit={submit}>
    <TextField label="Assignment title" name="title" required maxLength={120} />
    <Select label="Assignment type" name="kind" required>
      <option value="REPORT">Report</option><option value="PROJECT">Project</option><option value="CODE">Code</option>
    </Select>
    <TextField label="Maximum score" name="maxScore" type="number" min={1} max={10000} defaultValue={100} required />
    <ScheduleFields />
    <ActionError error={error} />
  </AdminForm>;
}
