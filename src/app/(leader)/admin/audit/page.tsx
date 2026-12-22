import type { Metadata } from "next";
import { dateFilter, optionalId } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { listAuditEvents } from "@/server/modules/members/audit";
import { requireLeaderPage, stringParam } from "../data";
import { AdminFilters, AdminPage, PageLinks } from "../presentation";

export const metadata: Metadata = { title: "Audit events" };
const path = "/admin/audit";

function filterName(value: string | undefined) {
  return value && /^[a-z][a-z0-9_.]*$/.test(value) ? value : undefined;
}

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const { db, access } = await requireLeaderPage(path);
  const query = await searchParams;
  const cursor = stringParam(query.cursor, 512);
  const action = filterName(stringParam(query.action, 80));
  const resourceType = filterName(stringParam(query.resourceType, 64));
  const resourceId = optionalId(query.resourceId);
  const from = dateFilter(query.from);
  const to = dateFilter(query.to, true);
  const invalid = !!(from && to && from >= to);
  const events = invalid ? undefined : await listAuditEvents(db, access, {
    limit: 20, after: pageCursor(cursor), action, resourceType, resourceId, from, to,
  });

  return <AdminPage current="audit" title="Audit events">
    <AdminFilters path={path}>
      <label className="ui-field__label grid gap-1">Action
        <input name="action" className="ui-control" maxLength={80} defaultValue={action} pattern="[a-z][a-z0-9_.]*" />
      </label>
      <label className="ui-field__label grid gap-1">Resource type
        <input name="resourceType" className="ui-control" maxLength={64} defaultValue={resourceType} pattern="[a-z][a-z0-9_.]*" />
      </label>
      <label className="ui-field__label grid gap-1">Resource ID
        <input name="resourceId" className="ui-control" maxLength={36} size={25} defaultValue={resourceId}
          pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}" />
      </label>
      <label className="ui-field__label grid gap-1">From (EAT)
        <input type="date" className="ui-control" name="from" defaultValue={from ? String(query.from) : ""} />
      </label>
      <label className="ui-field__label grid gap-1">Through (EAT)
        <input type="date" className="ui-control" name="to" defaultValue={to ? String(query.to) : ""} />
      </label>
    </AdminFilters>
    {invalid ? <p role="alert">Choose a through date on or after the from date.</p> : events && <>
      <DataTable label="Audit events" rows={events.data} rowKey={(row) => row.id} empty="No events match these filters."
        columns={[
          { id: "time", label: "Time", cell: (row) => <WorkspaceTime value={row.createdAt} /> },
          { id: "action", label: "Action", rowHeader: true, cell: (row) => row.action },
          { id: "actor", label: "Actor", cell: (row) => row.actorUserId ?? "System" },
          { id: "resource", label: "Resource", cell: (row) => <>{row.resourceType}<br />{row.resourceId}</> },
          { id: "details", label: "Details", cell: (row) => <details className="min-w-48">
            <summary className="cursor-pointer font-semibold">Event information<span className="sr-only"> for {row.action}</span></summary>
            <dl className="mt-2 grid gap-2">
              <div><dt className="font-semibold">Request ID</dt><dd>{row.requestId}</dd></div>
              {Object.entries(row.safeMetadata).map(([name, value]) => (
                <div key={name}><dt className="font-semibold">{name.replace(/([A-Z])/g, " $1").toLowerCase()}</dt>
                  <dd>{value === null ? "—" : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}</dd>
                </div>
              ))}
            </dl>
          </details> },
        ]} />
      <PageLinks path={path} search={{ cursor, action, resourceType, resourceId,
        from: from ? String(query.from) : undefined, to: to ? String(query.to) : undefined }} nextCursor={events.nextCursor} />
    </>}
  </AdminPage>;
}
