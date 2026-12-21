# Phase 08 — Partners and contracts

**Depends on:** 02 and 05 (private file service).  
**Owns:** leader-only partner registry, relationship status and private contract metadata/documents.  
**Work packages:** 08a partner CRUD; 08b contract metadata/uploads; 08c privacy tests.

Keep this module intentionally minimal: App Factory's contractual requirements are not yet refined. This is a record-keeping system, not a contract execution or legal-signing product.

## Data

| Table | Fields beyond shared columns |
|---|---|
| partners | name, organisation_type nullable, website_url nullable, contact_name nullable, contact_email nullable, notes nullable, status PROSPECT / ACTIVE / INACTIVE, relationship_started_at nullable, archived_at nullable |
| contracts | partner_id FK, title, description nullable, effective_on nullable, expires_on nullable, status DRAFT / ACTIVE / EXPIRED / TERMINATED, owner_user_id nullable, renewal_note nullable, archived_at nullable |
| contract_documents | contract_id FK, file_id FK unique, revision_number, uploaded_by_user_id, created_at; unique (contract_id,revision_number) |

Effective date <= expiry date if both provided. Partner organization names not automatically deduped by name; warn on obvious duplicate. Status managed by leader, with derived isExpired/expiryDueSoon based on date for filtering, do not claim contract legally binding based on UI status. Contract documents immutable versions, replacing document adds revision. Never overwrite prior history. Upload PDF via Phase 05 purpose CONTRACT_PDF, bound to an existing contract ID. Scan/validation and leader-only downloads apply even when partner archived. Never expose storage keys or contact PII to M/U/P.

No financial payment schedules, signatures, renewal automation, confidential external portals or public partner publicity. May add them after requirements are agreed. Audit access/mutations/downloads; redact document content and notes from audit metadata. For sensitive contract reclassification or removal require recent authentication.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET/POST | /admin/partners | L | List filters status/search / name, organisationType?, websiteUrl?, contactName?, contactEmail?, notes?, status |
| GET/PATCH | /admin/partners/:id | L | Details incl contract summaries / editable metadata, version |
| POST | /admin/partners/:id/archive | L | version; preserve contracts |
| GET/POST | /admin/partners/:id/contracts | L | List / title, description?, effectiveOn?, expiresOn?, status, ownerUserId?, renewalNote? |
| GET/PATCH | /admin/contracts/:id | L | Full details / allowed metadata, version |
| GET/POST | /admin/contracts/:id/documents | L | List versions / attach READY fileId, version |
| POST | /admin/contracts/:id/archive | L | version |
| GET | /files/:id/download | L only for CONTRACT_PDF | Delegates to Phase 05 with current leader check |

Validate website URL https, optional contact email syntax, date order, owner active leader where supplied. Membership removal immediately revokes partner/contract access; no signed link with excessive lifetime. Use no-store for all responses. Partners/contracts not visible on public roadmap or member directory.

## Acceptance criteria

- Leader can manage active/inactive partners, find current/expiring contracts, upload documents and retrieve historical versions.
- Nonleader cannot enumerate partner names, contacts, contract metadata, document IDs or private files; a guessed URL cannot bypass file authorization.
- Archive retains document history; invalid dates and attaching someone else's file rejected; stale updates produce 409.
- All changes and private downloads are audited without leaking contents.
