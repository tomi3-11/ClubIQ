import { Status, type Tone } from "@/components/ui/feedback";
import type { browseApplications } from "@/server/modules/admissions/applications";

type Application = Awaited<ReturnType<typeof browseApplications>>["data"][number];

const states = {
  PENDING: { label: "Pending review", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
} satisfies Record<Application["status"], { label: string; tone: Tone }>;

const date = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeZone: "Africa/Nairobi" });

export function AccountDate({ value }: { value: string }) {
  return <time dateTime={value}>{date.format(new Date(value))}</time>;
}

export function ApplicationStatus({ status }: { status: Application["status"] }) {
  const { tone, label } = states[status];
  return <Status tone={tone}>{label}</Status>;
}
