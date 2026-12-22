import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "@/server/http/cursor";
import { ApiError } from "@/server/http/errors";
import { listMembers } from "@/server/modules/members/service";
import { readResource, requireMemberPage } from "../data";
import { PageLinks, Workspace } from "../workspace";

export const metadata: Metadata = { title: "Member directory" };

function memberCursor(cursor?: string) {
  if (!cursor) return undefined;
  try { return decodeCursor(cursor, z.uuid()); }
  catch (error) {
    if (error instanceof ApiError && error.code === "VALIDATION_ERROR") return undefined;
    throw error;
  }
}

export default async function MembersPage({ searchParams }: PageProps<"/app/members">) {
  const search = await searchParams;
  const account = await requireMemberPage("/app/members", search);
  const cursor = typeof search.cursor === "string" ? search.cursor : undefined;
  const { data, after } = await readResource(listMembers(account.db, account.access, {
    after: memberCursor(cursor), limit: 24, status: account.me.membership?.role === "LEADER" ? "ACTIVE" : undefined,
  }));
  return (
    <Workspace account={account} current="members" title="Member directory">
      {data.length ? <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
        {data.map((member) => (
          <li key={member.userId} className="grid gap-1 rounded-xl border border-border bg-surface p-4">
            <Link className="font-semibold underline" href={`/app/members/${member.userId}`}>{member.displayName ?? "Club member"}</Link>
            <p className="text-sm text-muted">{member.role === "LEADER" ? "Leader" : "Member"}</p>
          </li>
        ))}
      </ul> : <p className="text-muted">No members on this page.</p>}
      <PageLinks path="/app/members" nextCursor={after ? encodeCursor(after) : null} search={{ cursor }} />
    </Workspace>
  );
}
