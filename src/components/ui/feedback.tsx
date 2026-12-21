import { CircleAlert, CircleCheck, CircleHelp, Clock, Info } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const toneIcons = { success: CircleCheck, warning: Clock, danger: CircleAlert, info: Info, neutral: CircleHelp };

export function Status({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  const Icon = toneIcons[tone];
  return <span className={`ui-status ui-tone--${tone}`}><Icon aria-hidden="true" size={16} />{children}</span>;
}

interface AlertProps {
  title: string;
  tone?: Tone;
  live?: "polite" | "assertive";
  children?: ReactNode;
}

export function Alert({ title, tone = "info", live, children }: AlertProps) {
  const Icon = toneIcons[tone];
  return (
    <div className={`ui-alert ui-tone--${tone}`} role={live === "assertive" ? "alert" : undefined}
      aria-live={live === "polite" ? "polite" : undefined}>
      <Icon className="ui-alert__icon" aria-hidden="true" size={20} />
      <div className="ui-alert__body"><p className="ui-alert__title">{title}</p>{children}</div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return (
    <div className="ui-toast" role="status" aria-live="polite" aria-atomic="true">
      {message ? <div className="ui-toast__message"><CircleCheck aria-hidden="true" size={20} />{message}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={`ui-skeleton ${className ?? ""}`} />;
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <p className="ui-empty__title">{title}</p>
      <div>{children}</div>
      {action ? <div className="ui-empty__action">{action}</div> : null}
    </div>
  );
}

export function Card({ tone = "surface", className, ...props }: ComponentProps<"div"> & { tone?: "surface" | "subtle" }) {
  return <div {...props} className={`ui-card ui-card--${tone} ${className ?? ""}`} />;
}

export function Progress({ label, value, max }: { label: string; value: number; max: number }) {
  if (max <= 0) return <div className="ui-progress"><p>{label}</p><p className="ui-field__help">Nothing to track yet.</p></div>;
  return (
    <label className="ui-progress">
      <span className="ui-progress__label">{label}<span className="ui-num">{value} of {max}</span></span>
      <progress value={value} max={max} />
    </label>
  );
}
