"use client";

import { useRouter } from "next/navigation";
import type { Revision } from "@/app/(member)/app/assignments/work-types";
import { Button } from "@/components/ui/button";
import { ActionError, useAdminAction } from "../actions";

export function AssignmentActions({ path }: { path: string }) {
  const router = useRouter();
  const { pending, error, run } = useAdminAction();
  async function clone() {
    const newRevision = await run<Revision>(`${path}/draft`, {}, "POST");
    if (newRevision) router.push(`${path}/revisions/${newRevision.id}`);
  }
  return <div className="grid gap-2">
    <Button variant="outline" pending={pending} pendingLabel="Creating…" onClick={clone}>Create revision draft</Button>
    <ActionError error={error} />
  </div>;
}
