import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Files, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { SignOut } from "@/app/(public)/auth/sign-out";
import { AccountWorkspace, inMemberView } from "../account-workspace";
import { applicationsHref, profileHref } from "../links";
import { requireAccount, type Account } from "../session";
import { ProfileForm } from "./form";
import styles from "../account.module.css";

export const metadata: Metadata = { title: "Account settings" };

function membershipInfo(membership: Account["me"]["membership"]) {
  if (!membership) return { label: "No membership", detail: "Check your overview for Friday Studio registration and application updates." };
  if (membership.status !== "ACTIVE") return {
    label: membership.status === "SUSPENDED" ? "Suspended" : "Removed",
    detail: "Contact a club leader if you have a question about your access.",
  };
  return {
    label: membership.role === "LEADER" ? "Active leader" : "Active member",
    detail: membership.role === "LEADER" ? "You can switch between the leadership and member workspaces from your account menu."
      : "Your enrolled cohorts determine which sessions and assignments you can open.",
  };
}

export default async function ProfilePage({ searchParams }: PageProps<"/account/profile">) {
  const { workspace } = await searchParams;
  const account = await requireAccount(profileHref(workspace === "member"));
  const { user, membership } = account.me;
  const asMember = inMemberView(account, workspace);
  const access = membershipInfo(membership);
  const AccessIcon = membership?.status === "ACTIVE" ? ShieldCheck : LockKeyhole;

  return (
    <AccountWorkspace account={account} asMember={asMember} title="Account settings" current="settings">
      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="profile-title">
          <header className={styles.heading}>
            <span className={styles.icon}><UserRound size={22} aria-hidden /></span>
            <h2 id="profile-title">Profile</h2>
          </header>
          <dl className={styles.email}>
            <dt><BadgeCheck size={17} aria-hidden />Verified personal email</dt>
            <dd>{user.email}</dd>
          </dl>
          <ProfileForm key={user.id} displayName={user.displayName} version={user.version} asMember={asMember} />
        </section>
        <section className={styles.access} aria-labelledby="membership-title">
          <header className={styles.heading}>
            <span className={styles.icon}><AccessIcon size={22} aria-hidden /></span>
            <h2 id="membership-title">Membership</h2>
          </header>
          <div className="grid gap-1">
            <p className="font-semibold">{access.label}</p>
            <p className="text-sm text-muted">{access.detail}</p>
          </div>
          <Link className={styles.link} href={membership ? applicationsHref({ asMember }) : "/app"}>
            <Files size={17} aria-hidden />{membership ? "View my applications" : "Friday Studio registration"}
            <ArrowRight size={16} aria-hidden />
          </Link>
          <div className={styles.session}>
            <p>Signed in on this device</p>
            <SignOut />
          </div>
        </section>
      </div>
    </AccountWorkspace>
  );
}
