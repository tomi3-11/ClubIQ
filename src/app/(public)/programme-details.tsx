import { springIntake } from "@/shared/programme";
import { DataTable } from "@/components/ui/data-table";
import type { ProgrammeSlot } from "./data";

const dateFormat = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "full" });
const dateShort = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short" });
const timeFormat = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", hour: "numeric", minute: "2-digit", hourCycle: "h12" });

export function programmeStart(schedule: ProgrammeSlot[], track: string) {
  return schedule.find((slot) => slot.track === track && slot.status !== "CANCELLED");
}

export function ProgrammeDate({ value }: { value: Date }) {
  return <time dateTime={value.toISOString()}>{dateFormat.format(value)}</time>;
}

export function ProgrammeTime({ slot }: { slot: ProgrammeSlot }) {
  return <>{timeFormat.formatRange(slot.startsAt, slot.endsAt)} EAT</>;
}

export function TrackSchedule({ schedule }: { schedule: ProgrammeSlot[] }) {
  return (
    <dl className="m-0 grid gap-4 sm:grid-cols-2">
      {[springIntake.studio, springIntake.dsa].map((track) => {
        const first = programmeStart(schedule, track.track);
        return (
          <div key={track.track} className="grid content-start gap-1">
            <dt className="font-semibold">{track.title}</dt>
            {first && <dd><ProgrammeDate value={first.startsAt} /></dd>}
            <dd>{track.weeks} weeks{first && <> · <ProgrammeTime slot={first} /></>}</dd>
            <dd className="text-sm">{track.workload}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function ProgrammeTimetable({ schedule }: { schedule: ProgrammeSlot[] }) {
  const byWeek = Map.groupBy(schedule, (slot) => slot.week);
  const weeks = [...byWeek].sort(([a], [b]) => a - b).map(([week, slots]) => ({ week, slots }));

  function times(slots: ProgrammeSlot[], track: string) {
    const day = slots.filter((slot) => slot.track === track);
    return day.length ? (
      <ul className="m-0 grid list-none gap-2 p-0">
        {day.map((slot, index) => <li key={`${slot.startsAt.toISOString()}-${index}`} className="grid">
          <time dateTime={slot.startsAt.toISOString()} className="font-semibold">{dateShort.format(slot.startsAt)}</time>
          <span className="text-muted">{slot.status === "CANCELLED" ? "Cancelled" : <ProgrammeTime slot={slot} />}</span>
        </li>)}
      </ul>
    ) : <span className="text-muted">No session</span>;
  }

  return (
    <DataTable label="Spring 2027 timetable" rows={weeks} rowKey={({ week }) => String(week)}
      empty="No session dates have been published." columns={[
        { id: "week", label: "Week", rowHeader: true, cell: ({ week }) => week },
        { id: "dsa", label: "Wednesday DSA", cell: ({ slots }) => times(slots, springIntake.dsa.track) },
        { id: "studio", label: "Friday Studio", cell: ({ slots }) => times(slots, springIntake.studio.track) },
      ]} />
  );
}
