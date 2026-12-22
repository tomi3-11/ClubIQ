import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { readResource } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { listPartners } from "@/server/modules/partners/registry";
import { choice, requireLeaderPage, stringParam } from "../data";
import { AdminDate, AdminFilters, AdminPage, FilterSelect, PageLinks, StateLabel } from "../presentation";
import { PartnerForm } from "./partner-form";
import { partnerStatuses } from "./partner-options";

export const metadata: Metadata = { title: "Partners and contracts" };
const path = "/admin/partners";

export default async function PartnersPage({ searchParams }: PageProps<"/admin/partners">) {
  const { db, access } = await requireLeaderPage(path);
  const query = await searchParams;
  const cursor = stringParam(query.cursor, 512);
  const search = stringParam(query.search);
  const archived = query.records === "archived";
  const status = choice(query.status, partnerStatuses);
  const partners = await readResource(listPartners(db, access, { search, archived, status, limit: 20, after: pageCursor(cursor) }, randomUUID()));
  return <AdminPage current="partners" title="Partners & contracts" action={<PartnerForm />}>
    <AdminFilters path={path}>
      <label className="ui-field__label grid gap-1">Search partners
        <input type="search" name="search" className="ui-control" maxLength={120} defaultValue={search} />
      </label>
      <FilterSelect label="Status" name="status" value={status} options={[...partnerStatuses]} />
      <FilterSelect label="Records" name="records" all="Current" value={archived ? "archived" : ""} options={["archived"]} />
    </AdminFilters>
    <DataTable label="Partners" rows={partners.data} rowKey={(row) => row.id} empty="No partners match these filters."
      columns={[
        { id: "name", label: "Partner", rowHeader: true, cell: (row) => <Link href={`${path}/${row.id}`}>{row.name}</Link> },
        { id: "type", label: "Organisation type", cell: (row) => row.organisationType ?? "—" },
        { id: "status", label: "Status", cell: (row) => <StateLabel value={row.archivedAt ? "ARCHIVED" : row.status} /> },
        { id: "since", label: "Relationship since", cell: (row) => row.relationshipStartedAt ? <AdminDate value={row.relationshipStartedAt} /> : "—" },
      ]} />
    <PageLinks path={path} search={{ cursor, search, status, records: archived ? "archived" : undefined }} nextCursor={partners.nextCursor} />
  </AdminPage>;
}
