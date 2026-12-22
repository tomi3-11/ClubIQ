"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { authPost, type SignInMethod } from "../auth/auth-client";

export function SignInForm({ methods, returnTo, initialError, verifiedEmail }: {
  methods: SignInMethod[];
  returnTo: string;
  initialError?: string;
  verifiedEmail?: string;
}) {
  const [pending, setPending] = useState<SignInMethod>();
  const [error, setError] = useState(initialError);
  const email = methods.includes("resend");
  const oauth = methods.filter((method) => method !== "resend");

  async function start(method: SignInMethod, address?: string) {
    setPending(method);
    setError(undefined);
    try {
      const destination = await authPost(method, returnTo, address);
      window.location.assign(verifiedEmail && method === "resend" ? `${destination}&verify=email` : destination);
    } catch (error) {
      setError(error instanceof TypeError ? "Sign-in is temporarily unavailable. Try again."
        : error instanceof Error ? error.message : "Sign-in could not be started.");
      setPending(undefined);
    }
  }

  function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get("email")).trim();
    void start("resend", address);
  }

  return (
    <div className="grid gap-5">
      {error && <p role="alert" className="ui-field__error">{error}</p>}
      {email && (
        <form method="post" onSubmit={sendLink} className="grid gap-4">
          <TextField label="Personal email" type="email" name="email" autoComplete="email" required maxLength={254}
            defaultValue={verifiedEmail} readOnly={!!verifiedEmail} />
          <Button type="submit" pending={pending === "resend"} pendingLabel="Sending…" disabled={!!pending}>Send sign-in link</Button>
        </form>
      )}
      {email && oauth.length > 0 && <p className="text-center text-sm text-muted">or</p>}
      {oauth.map((method) => (
        <Button key={method} variant="outline" pending={pending === method} pendingLabel="Connecting…" disabled={!!pending}
          onClick={() => start(method)}>Continue with {method === "google" ? "Google" : "GitHub"}</Button>
      ))}
      {!methods.length && <p role="status" className="text-muted">Sign-in is temporarily unavailable. Try again later.</p>}
    </div>
  );
}
