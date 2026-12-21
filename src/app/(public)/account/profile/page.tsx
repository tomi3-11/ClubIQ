import type { Metadata } from "next";
import { SignOut } from "../../auth/sign-out";
import { requireAccount } from "../session";
import { ProfileForm } from "./form";

export const metadata: Metadata = { title: "Profile" };

const membershipLabels = { ACTIVE: "Active", SUSPENDED: "Suspended", REMOVED: "Removed" } as const;

export default async function ProfilePage() {
  const { me } = await requireAccount("/account/profile");
  return (
    <section className="grid justify-items-start gap-5">
      <h1 className="display-title">Profile</h1>
      <dl className="m-0 grid w-full gap-4 rounded-editorial-card border border-border bg-surface p-6">
        <div><dt className="font-semibold">Verified personal email</dt><dd className="break-words">{me.user.email}</dd></div>
        <div><dt className="font-semibold">Membership</dt>
          <dd>{me.membership ? membershipLabels[me.membership.status] : "No membership"}</dd>
        </div>
      </dl>
      <ProfileForm displayName={me.user.displayName} version={me.user.version} />
      <SignOut />
    </section>
  );
}
