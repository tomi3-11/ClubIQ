import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { signInHref } from "../../account/session";
import { AuthCard } from "../card";
import { authReturnTo } from "../return-to";

export const metadata: Metadata = { title: "Check your email", robots: { index: false } };

export default async function CheckEmailPage({ searchParams }: PageProps<"/auth/check-email">) {
  const { returnTo, verify } = await searchParams;
  const signIn = signInHref(authReturnTo(returnTo));
  return (
    <AuthCard title="Check your email">
      <p className="text-muted">If the address is eligible, a sign-in link has been sent. Open it within 15 minutes.</p>
      <p className="text-muted">Check your spam folder if it hasn’t arrived. You can request a new link from the sign-in page.</p>
      <div><ButtonLink href={verify === "email" ? `${signIn}&verify=email` : signIn} variant="outline">Back to sign-in</ButtonLink></div>
    </AuthCard>
  );
}
