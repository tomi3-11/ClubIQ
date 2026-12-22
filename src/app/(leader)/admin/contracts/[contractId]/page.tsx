import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { idParam, readResource } from "@/app/(member)/app/data";
import { WorkspaceTime } from "@/app/(member)/app/learning";
import { workCapabilities } from "@/app/(member)/app/assignments/work-data";
import { pageCursor } from "@/app/(public)/data";
import { DataTable } from "@/components/ui/data-table";
import { ownContractDraftPdfs } from "@/server/modules/files/service";
import { documentVersions, getContract, getPartner } from "@/server/modules/partners/registry";
import { ConfirmMutation } from "../../actions";
import { requireLeaderPage, stringParam } from "../../data";
import { AdminDate, AdminPage, PageLinks, panel, StateLabel } from "../../presentation";
import { activeContractOwners, ContractDate } from "../contract-data";
import { ContractDocumentDownload, ContractFileUpload } from "../contract-files";
import { ContractForm } from "../contract-form";

export const metadata: Metadata = { title: "Contract record" };
const decimal = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 1 });

export default async function ContractPage({ params, searchParams }: PageProps<"/admin/contracts/[contractId]">) {
  const id = idParam((await params).contractId);
  const path = `/admin/contracts/${id}`;
  const account = await requireLeaderPage(path);
  const { db, access } = account;
  const requestId = randomUUID();
  const cursor = stringParam((await searchParams).cursor, 512);
  const [contract, documents, owners] = await Promise.all([
    readResource(getContract(db, access, id, requestId)),
    readResource(documentVersions(db, access, id, { limit: 20, after: pageCursor(cursor) }, requestId)),
    activeContractOwners(account),
  ]);
  const [partner, pendingFiles] = await Promise.all([
    readResource(getPartner(db, access, contract.partnerId, requestId)),
    contract.archivedAt ? [] : ownContractDraftPdfs(db, access, id),
  ]);
  const owner = owners.find((item) => item.userId === contract.ownerUserId);
  const verifyHref = `/sign-in?${new URLSearchParams({ verify: "email", returnTo: path })}`;
  return <AdminPage current="partners" title={contract.title} crumbs={[
    { href: "/admin/partners", text: "Partners & contracts" }, { href: `/admin/partners/${partner.id}`, text: partner.name },
  ]} action={!contract.archivedAt && <div className="flex flex-wrap gap-2">
    <ContractForm partnerId={partner.id} contract={contract} owners={owners} verifyHref={verifyHref} />
    <ConfirmMutation label="Archive contract" path={`${path}/archive`} body={{ version: contract.version }} danger verifyHref={verifyHref}
      description="Archive this contract and retain its private document versions. Recent email verification is required." />
  </div>}>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
      <section className={panel}>
        <h2>Contract details</h2>
        <StateLabel value={contract.archivedAt ? "ARCHIVED" : contract.status} />
        {contract.archivedAt && <p>Archived on <AdminDate value={contract.archivedAt} /></p>}
        <dl className="m-0 grid gap-3">
          <div><dt className="font-semibold">Effective date</dt><dd><ContractDate date={contract.effectiveOn} /></dd></div>
          <div><dt className="font-semibold">Expiry date</dt>
            <dd><ContractDate date={contract.expiresOn} expired={contract.isExpired} soon={contract.expiryDueSoon} /></dd></div>
          <div><dt className="font-semibold">Owner</dt><dd className="break-all">{owner?.displayName ?? contract.ownerUserId ?? "Unassigned"}</dd></div>
        </dl>
      </section>
      <section className={panel}>
        <h2>Description and renewal</h2>
        <dl className="m-0 grid min-w-0 gap-3">
          <div><dt className="font-semibold">Description</dt><dd className="whitespace-pre-wrap break-words">{contract.description ?? "—"}</dd></div>
          <div><dt className="font-semibold">Renewal note</dt><dd className="whitespace-pre-wrap break-words">{contract.renewalNote ?? "—"}</dd></div>
        </dl>
      </section>
    </div>
    <section className={panel}>
      <h2>Private documents</h2>
      <DataTable label="Contract document versions" rows={documents.data} rowKey={(row) => row.id} empty="No PDFs attached."
        columns={[
          { id: "version", label: "Revision", rowHeader: true, cell: (row) => row.revisionNumber },
          { id: "name", label: "Document", cell: (row) => row.originalName },
          { id: "size", label: "Size", numeric: true, cell: (row) => `${decimal.format(row.sizeBytes / 1024)} KiB` },
          { id: "date", label: "Added", cell: (row) => <WorkspaceTime value={row.createdAt} /> },
          { id: "by", label: "Uploaded by", cell: (row) => owners.find((item) => item.userId === row.uploadedByUserId)?.displayName ?? row.uploadedByUserId },
          { id: "download", label: "Download", cell: (row) => <ContractDocumentDownload id={row.fileId} name={row.originalName} /> },
        ]} />
      <PageLinks path={path} search={{ cursor }} nextCursor={documents.nextCursor} />
      {!contract.archivedAt && <ContractFileUpload id={id} version={contract.version} initial={pendingFiles} uploadsEnabled={workCapabilities().uploads} />}
    </section>
  </AdminPage>;
}
