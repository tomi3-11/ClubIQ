import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { signInHref } from "@/app/account/session";
import { AuthCard } from "../card";
import { signInError } from "../messages";
import { authReturnTo } from "../return-to";

export const metadata: Metadata = { title: "Sign-in issue", robots: { index: false }, referrer: "no-referrer" };

export default async function AuthErrorPage({ searchParams }: PageProps<"/auth/error">) {
  const { reason, error, callbackUrl } = await searchParams;
  return (
    <AuthCard title="Couldn’t sign in">
      <p className="text-muted">{signInError(reason, error) ?? "Sign-in could not be completed. Try again."}</p>
      <div><ButtonLink href={signInHref(authReturnTo(callbackUrl))}>Back to sign-in</ButtonLink></div>
    </AuthCard>
  );
}
