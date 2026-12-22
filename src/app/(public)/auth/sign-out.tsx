"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authPost } from "./auth-client";

export function useSignOut(returnTo = "/") {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");
    try {
      window.location.assign(await authPost("signout", returnTo));
    } catch {
      setError("Sign-out could not be completed. Try again.");
      setPending(false);
    }
  }

  return { signOut, pending, error };
}

export function SignOut({ returnTo = "/", label = "Sign out" }: { returnTo?: string; label?: string }) {
  const { signOut, pending, error } = useSignOut(returnTo);
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="outline" pending={pending} pendingLabel="Signing out…" onClick={signOut}>{label}</Button>
      {error && <p role="alert" className="ui-field__error">{error}</p>}
    </div>
  );
}
