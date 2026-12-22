import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMember } from "@/server/modules/members/service";
import { idParam, readResource, requireMemberPage } from "../../data";
import { panel, Workspace } from "../../workspace";

export const metadata: Metadata = { title: "Member profile" };

export default async function MemberProfile({ params }: PageProps<"/app/members/[userId]">) {
  const id = idParam((await params).userId);
  const account = await requireMemberPage(`/app/members/${id}`);
  const member = await readResource(getMember(account.db, account.access, id));
  if ("status" in member && member.status !== "ACTIVE") notFound();
  return (
    <Workspace account={account} current="members" title={member.displayName ?? "Club member"}>
      <p className={panel}>{member.role === "LEADER" ? "Club leader" : "Club member"}</p>
      <Link href="/app/members" className="w-fit underline">Back to member directory</Link>
    </Workspace>
  );
}
