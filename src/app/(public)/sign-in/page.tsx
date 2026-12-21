import type { Metadata } from "next";
import { authConfig } from "@/server/auth/config";
import { ApiError } from "@/server/http/errors";
import { emailConfig } from "@/server/integrations/email/send";
import { readAccount } from "../account/session";
import type { SignInMethod } from "../auth/auth-client";
import { AuthCard } from "../auth/card";
import { signInError } from "../auth/messages";
import { authReturnTo } from "../auth/return-to";
import { SignOut } from "../auth/sign-out";
import { SignInForm } from "./form";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

function availableMethods() {
  const methods: SignInMethod[] = [];
  try {
    const config = authConfig();
    if (config.google) methods.push("google");
    if (config.github) methods.push("github");
    emailConfig();
    methods.push("resend");
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "UNAVAILABLE") throw error;
  }
  return methods;
}

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const { returnTo, callbackUrl, reason, error } = await searchParams;
  const destination = authReturnTo(returnTo ?? callbackUrl);
  const account = await readAccount();
  const message = signInError(reason, error);

  return (
    <AuthCard title="Sign in">
      {account.state === "verified" ? (
        <>
          {message && <p role="status" className="text-muted">{message}</p>}
          <p className="break-words text-muted">Signed in as {account.me.user.email}.</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={destination}>Continue</ButtonLink>
            <SignOut label="Use a different account" returnTo={destination} />
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">Use a personal email address. University email addresses are blocked.</p>
          <SignInForm methods={availableMethods()} returnTo={destination}
            initialError={message ?? (account.state === "blocked" ? "Sign in again with a verified personal email." : undefined)} />
        </>
      )}
    </AuthCard>
  );
}
