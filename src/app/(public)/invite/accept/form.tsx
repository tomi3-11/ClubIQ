"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { accountMutation } from "../../account/mutation";

export function AcceptInviteForm({ email }: { email?: string }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const value = fragment.get("token");
      if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
      setToken(value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const refresh = () => router.refresh();
    if (!email) window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [email, router]);

  async function accept() {
    if (!token) return;
    setPending(true);
    setError(undefined);
    const result = await accountMutation("/api/v1/member-invites/accept", { token }, "POST");
    if (result.data) {
      setToken(null);
      window.location.assign("/app");
      return;
    }
    const code = result.error?.code;
    setError(code === "NOT_FOUND" ? "This invitation could not be found for your verified email. Check which email received it."
      : code === "CONFLICT" ? "This invitation may have expired, been revoked, or already been used. Ask a club leader for help."
        : result.error?.message);
    setPending(false);
  }

  if (token === undefined) return <p role="status" className="text-muted">Reading invitation…</p>;
  if (!token) return <p className="text-muted">Open the original invitation link from your email.</p>;
  if (!email) {
    return (
      <>
        <p className="text-muted">Sign in with the personal email that received the invitation, then return to this tab.</p>
        <div><ButtonLink href="/sign-in" target="_blank" rel="noreferrer">Sign in (opens in a new tab)</ButtonLink></div>
        <div><Button variant="outline" onClick={() => router.refresh()}>I’ve signed in</Button></div>
      </>
    );
  }
  return (
    <>
      <p className="break-words text-muted">Accept this invitation as {email}.</p>
      {error && <p role="alert" className="ui-field__error">{error}</p>}
      <div><Button pending={pending} pendingLabel="Accepting…" onClick={accept}>Accept invitation</Button></div>
      <p className="text-sm text-muted">If you need to switch accounts, sign out from your profile and reopen the invitation email.</p>
    </>
  );
}
