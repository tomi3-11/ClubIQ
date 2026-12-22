import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { idParam, readResource } from "@/app/(member)/app/data";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { getPartner, listContracts } from "@/server/modules/partners/registry";
import { ConfirmMutation } from "../../actions";
import { ContractForm } from "../../contracts/contract-form";
import { activeContractOwners, ContractDate } from "../../contracts/contract-data";
import { requireLeaderPage, stringParam } from "../../data";
import { AdminDate, AdminPage, PageLinks, panel, StateLabel } from "../../presentation";
import { PartnerForm } from "../partner-form";

export const metadata: Metadata = { title: "Partner record" };

export default async function PartnerPage({ params, searchParams }: PageProps<"/admin/partners/[partnerId]">) {
  const id = idParam((await params).partnerId);
  const path = `/admin/partners/${id}`;
  const account = await requireLeaderPage(path);
  const { db, access } = account;
  const requestId = randomUUID();
  const cursor = stringParam((await searchParams).cursor, 512);
  const [partner, contracts, owners] = await Promise.all([
    readResource(getPartner(db, access, id, requestId)),
    readResource(listContracts(db, access, id, { limit: 20, after: pageCursor(cursor) }, requestId)),
    activeContractOwners(account),
  ]);
  return <AdminPage current="partners" title={partner.name} crumbs={[{ href: "/admin/partners", text: "Partners & contracts" }]}
    action={!partner.archivedAt && <div className="flex flex-wrap gap-2">
      <PartnerForm partner={partner} />
      <ConfirmMutation label="Archive partner" path={`${path}/archive`} body={{ version: partner.version }} danger
        description="Archive this relationship and keep its existing contracts and documents available to leaders." />
    </div>}>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <section className={panel}>
        <h2>Relationship</h2>
        <StateLabel value={partner.archivedAt ? "ARCHIVED" : partner.status} />
        {partner.archivedAt && <p>Archived on <AdminDate value={partner.archivedAt} /></p>}
        <dl className="m-0 grid gap-3">
          <div><dt className="font-semibold">Organisation type</dt><dd>{partner.organisationType ?? "—"}</dd></div>
          <div><dt className="font-semibold">Relationship since</dt>
            <dd>{partner.relationshipStartedAt ? <AdminDate value={partner.relationshipStartedAt} /> : "—"}</dd>
          </div>
          {partner.websiteUrl && <div><dt className="font-semibold">Website</dt><dd>
            <a className="break-all underline" href={partner.websiteUrl} rel="external noreferrer">{partner.websiteUrl}</a>
          </dd></div>}
        </dl>
      </section>
      <section className={panel}>
        <h2>Contact and notes</h2>
        <dl className="m-0 grid min-w-0 gap-3">
          <div><dt className="font-semibold">Contact</dt><dd className="break-words">{partner.contactName ?? "—"}</dd></div>
          <div><dt className="font-semibold">Email</dt><dd className="break-all">{partner.contactEmail ?? "—"}</dd></div>
          <div><dt className="font-semibold">Notes</dt><dd className="whitespace-pre-wrap break-words">{partner.notes ?? "—"}</dd></div>
        </dl>
      </section>
    </div>
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3">
        <h2>Contracts</h2>
        {!partner.archivedAt && <ContractForm partnerId={id} owners={owners} />}
      </div>
      <DataTable label="Partner contracts" rows={contracts.data} rowKey={(row) => row.id} empty="No contracts recorded."
        columns={[
          { id: "title", label: "Contract", rowHeader: true, cell: (row) => <Link href={`/admin/contracts/${row.id}`}>{row.title}</Link> },
          { id: "status", label: "Status", cell: (row) => <StateLabel value={row.archivedAt ? "ARCHIVED" : row.status} /> },
          { id: "effective", label: "Effective", cell: (row) => <ContractDate date={row.effectiveOn} /> },
          { id: "expires", label: "Expiry", cell: (row) => <ContractDate date={row.expiresOn} expired={row.isExpired} soon={row.expiryDueSoon} /> },
        ]} />
      <PageLinks path={path} search={{ cursor }} nextCursor={contracts.nextCursor} />
    </section>
  </AdminPage>;
}
