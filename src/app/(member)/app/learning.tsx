import Link from "next/link";
import type { ReactNode } from "react";
import type { listAssignments } from "@/server/modules/assignments/service";
import type { ownProgress } from "@/server/modules/assignments/progress";
import type { listSessions } from "@/server/modules/curriculum/sessions";
import type { listReports } from "@/server/modules/reports/service";
import { Button, ButtonLink } from "@/components/ui/button";
import type { TrackOption } from "./data";

type Assignment = Awaited<ReturnType<typeof listAssignments>>["data"][number];
type Progress = Awaited<ReturnType<typeof ownProgress>>["data"][number];
type Session = Awaited<ReturnType<typeof listSessions>>["data"][number];
type Report = Awaited<ReturnType<typeof listReports>>["data"][number];

const schedule = new Intl.DateTimeFormat("en-KE", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
});
const shortTime = new Intl.DateTimeFormat("en-KE", { timeStyle: "short", timeZone: "Africa/Nairobi" });
const dayKey = new Intl.DateTimeFormat("en-CA", { dateStyle: "short", timeZone: "Africa/Nairobi" });
const sessionLabels = { PLANNED: "Planned", COMPLETED: "Completed", CANCELLED: "Cancelled" } as const;
const attemptLabels = {
  DRAFT: "Draft", SUBMITTED: "Submitted", EVALUATING: "Evaluating", REVIEW_PENDING: "Awaiting review",
  EVALUATION_FAILED: "Evaluation unavailable", GRADED: "Graded",
} as const;
const assignmentKinds = { CODE: "Code", REPORT: "Report", PROJECT: "Project" } as const;

export function WorkspaceTime({ value }: { value: string }) {
  return <time dateTime={value}>{schedule.format(new Date(value))} EAT</time>;
}

export function SessionTime({ session }: { session: Pick<Session, "startsAt" | "endsAt"> }) {
  const start = new Date(session.startsAt);
  const end = new Date(session.endsAt);
  return (
    <span>
      <time dateTime={session.startsAt}>{schedule.format(start)}</time>
      {" – "}
      <time dateTime={session.endsAt}>{dayKey.format(start) === dayKey.format(end) ? shortTime.format(end) : schedule.format(end)}</time>
      {" EAT"}
    </span>
  );
}

export function SessionLocation({ location }: { location: Session["location"] }) {
  if (!location) return null;
  const url = URL.parse(location);
  if (url?.protocol === "https:" && !url.username && !url.password) {
    return <a href={url.href} rel="external noreferrer" className="w-fit underline">Session link</a>;
  }
  return <p className="break-words">{location}</p>;
}

export function SessionBadge({ status }: { status: Session["status"] }) {
  return <span className="w-fit rounded-full border border-current px-3 py-1 text-sm font-semibold">{sessionLabels[status]}</span>;
}

export function SessionList({ sessions }: { sessions: Session[] }) {
  return (
    <ul className="m-0 grid min-w-0 list-none gap-3 p-0 sm:grid-cols-2">
      {sessions.map((session) => (
        <li key={session.id} className="grid min-w-0 content-start gap-2 rounded-xl border border-border bg-surface p-4">
          <SessionBadge status={session.status} />
          <p className="text-sm text-muted">{session.track.name} · Week {session.week}</p>
          <h3 className="break-words">
            <Link className="underline" href={`/app/sessions/${session.id}`}>{session.title}</Link>
          </h3>
          <p className="text-sm"><SessionTime session={session} /></p>
          {session.status !== "CANCELLED" && <SessionLocation location={session.location} />}
        </li>
      ))}
    </ul>
  );
}

export function AttemptStatus({ progress }: { progress?: Progress }) {
  const latest = progress?.latestAttempt;
  return (
    <span>
      {latest ? attemptLabels[latest.status] : "Not started"}{latest?.isLate && " · Submitted late"}
    </span>
  );
}

export function AssignmentList({ assignments, progress, tracks }: {
  assignments: Assignment[];
  progress: ReadonlyMap<string, Progress>;
  tracks?: TrackOption[];
}) {
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {assignments.map((item) => {
        const own = progress.get(item.id);
        const latest = own?.latestAttempt;
        const name = tracks?.find((track) => track.slug === item.track)?.name ?? item.track;
        return (
          <li key={item.id} className="grid gap-2 rounded-xl border border-border bg-surface p-4 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-1">
              <h3 className="break-words"><Link href={`/app/assignments/${item.id}`} className="underline">{item.title}</Link></h3>
              <p className="text-sm text-muted">{name} · Week {item.week}{item.kind && ` · ${assignmentKinds[item.kind]}`}</p>
              {item.dueAt && <p className="text-sm">Due <WorkspaceTime value={item.dueAt} /></p>}
            </div>
            <div className="grid content-start gap-1 text-sm">
              <p className="font-semibold"><AttemptStatus progress={own} /></p>
              {latest?.finalScore != null && (
                <p>Score {latest.finalScore}{latest.revisionId === item.currentRevisionId && own?.maxScore != null ? ` / ${own.maxScore}` : " points"}</p>
              )}
              {item.lifecycle === "CLOSED" && <p>Closed</p>}
              {item.lifecycle === "ARCHIVED" && <p>Archived</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function ReportList({ reports }: { reports: Report[] }) {
  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {reports.map(({ id, revision }) => revision && (
        <li key={id} className="grid gap-2 rounded-xl border border-border bg-surface p-4">
          <h3 className="break-words"><Link href={`/app/reports/${id}`} className="underline">{revision.title}</Link></h3>
          <p className="break-words text-muted">{revision.summary}</p>
          {revision.publishedAt && <p className="text-sm text-muted"><WorkspaceTime value={revision.publishedAt} /></p>}
        </li>
      ))}
    </ul>
  );
}

export function Filters({ path, tracks, track, children }: {
  path: string;
  tracks?: TrackOption[];
  track?: string;
  children?: ReactNode;
}) {
  return (
    <form action={path} method="get" aria-label="Filters" className="flex flex-wrap items-end gap-3 rounded-xl bg-sage p-4">
      {!!tracks?.length && (
        <label className="ui-field__label">
          Track
          <select className="ui-control mt-1" name="track" defaultValue={track ?? ""}>
            <option value="">All tracks</option>
            {tracks.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
      )}
      {children}
      <Button type="submit">Apply filters</Button>
      <ButtonLink href={path} variant="ghost">Reset filters</ButtonLink>
    </form>
  );
}

export function WeekFilter({ value }: { value?: number }) {
  return (
    <label className="ui-field__label">
      Week
      <input className="ui-control mt-1 w-24" type="number" name="week" min={1} max={40} step={1} defaultValue={value} />
    </label>
  );
}
