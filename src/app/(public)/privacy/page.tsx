import type { Metadata } from "next";
import { connection } from "next/server";
import { publishedNotice } from "./notice";

export const metadata: Metadata = { title: "Privacy notice" };

export default async function PrivacyPage() {
  await connection();
  const notice = publishedNotice();
  return (
    <article className="mx-auto grid max-w-3xl gap-5 px-page py-section">
      <h1 className="display-title">Privacy notice</h1>
      {notice ? (
        <>
          <p className="text-sm text-muted">Version {notice.version}</p>
          <div className="whitespace-pre-wrap break-words">{notice.text}</div>
        </>
      ) : <p className="text-muted">The privacy notice is currently unavailable.</p>}
    </article>
  );
}
