import type { browseApplications } from "@/server/modules/admissions/applications";

type Application = Awaited<ReturnType<typeof browseApplications>>["data"][number];

const labels = {
  PENDING: "Pending review", APPROVED: "Approved", REJECTED: "Rejected", WITHDRAWN: "Withdrawn",
} satisfies Record<Application["status"], string>;

const date = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeZone: "Africa/Nairobi" });

export function AccountDate({ value }: { value: string }) {
  return <time dateTime={value}>{date.format(new Date(value))}</time>;
}

export function ApplicationStatus({ status }: { status: Application["status"] }) {
  return (
    <span className="inline-flex w-fit rounded-full bg-sage px-3 py-1 text-sm font-semibold text-primary">
      {labels[status]}
    </span>
  );
}
