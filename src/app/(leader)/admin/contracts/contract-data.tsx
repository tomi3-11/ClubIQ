import "server-only";
import { listMembers } from "@/server/modules/members/service";
import type { AdminAccount } from "../data";
import type { ContractOwner } from "./contract-form";

export async function activeContractOwners({ db, access }: AdminAccount) {
  const owners: ContractOwner[] = [];
  let after: string | undefined;
  do {
    const page = await listMembers(db, access, { after, limit: 100, role: "LEADER", status: "ACTIVE", eligibleOnly: true });
    owners.push(...page.data.map(({ userId, displayName }) => ({ userId, displayName })));
    after = page.after ?? undefined;
  } while (after);
  return owners.sort((left, right) => left.displayName.localeCompare(right.displayName));
}

const calendar = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeZone: "UTC" });

export function ContractDate({ date, expired, soon }: { date: string | null; expired?: boolean; soon?: boolean }) {
  if (!date) return <>—</>;
  return <><time dateTime={date}>{calendar.format(new Date(date))}</time>{expired ? " · Date passed" : soon ? " · Within 30 days" : ""}</>;
}
