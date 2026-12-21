export function signInError(reason: string | string[] | undefined, error: string | string[] | undefined) {
  if (reason === "email" || error === "AccessDenied") {
    return "Use a verified personal email address. University email addresses are blocked.";
  }
  if (reason === "method" || error === "OAuthAccountNotLinked" || error === "AccountNotLinked") {
    return "Sign in with the method you originally used, or use a sign-in link sent to your personal email.";
  }
  if (reason === "disabled") return "This account is disabled. Contact a club leader for help.";
  if (error === "Verification") return "This sign-in link has expired or has already been used. Request a new one.";
  if (error === "MissingCSRF") return "Your sign-in request expired. Try again.";
  if (error || reason) return "Sign-in is temporarily unavailable. Try again or choose another method.";
  return undefined;
}
