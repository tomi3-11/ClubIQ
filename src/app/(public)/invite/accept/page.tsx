import type { Metadata } from "next";
import { readAccount } from "../../account/session";
import { AuthCard } from "../../auth/card";
import { AcceptInviteForm } from "./form";

export const metadata: Metadata = { title: "Club invitation", robots: { index: false }, referrer: "no-referrer" };

export default async function InvitePage() {
  const account = await readAccount();
  return (
    <AuthCard title="Join App Factory">
      <AcceptInviteForm email={account.state === "verified" ? account.me.user.email : undefined} />
    </AuthCard>
  );
}
