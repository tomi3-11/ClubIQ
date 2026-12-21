import type { ReactNode } from "react";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-page py-section">
      <section className="grid gap-5 rounded-editorial-card border border-border bg-surface p-6 sm:p-9">
        <h1 className="display-title">{title}</h1>
        {children}
      </section>
    </div>
  );
}
