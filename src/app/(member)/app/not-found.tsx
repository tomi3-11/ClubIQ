import Link from "next/link";

export default function WorkspaceNotFound() {
  return (
    <main id="workspace-content" tabIndex={-1} className="mx-auto grid max-w-2xl justify-items-start gap-4 px-page py-section">
      <h1 className="display-title">Page unavailable</h1>
      <p>This page could not be found or is unavailable to your account.</p>
      <Link href="/app">Back to overview</Link>
    </main>
  );
}
