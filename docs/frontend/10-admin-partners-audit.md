# F10 — Partner and contract management, audit

**Depends on:** F06/F08; backend 01, 05, 08.  
**Work packages:** F10a partner registry; F10b contract record/files; F10c audit and access checks.

## Routes

| Page | Route | API relative /api/v1 |
|---|---|---|
| Partner registry | /admin/partners | GET/POST /admin/partners |
| Partner detail | /admin/partners/[partnerId] | GET/PATCH /admin/partners/:id, POST /archive; GET/POST /admin/partners/:id/contracts |
| Contract detail and documents | /admin/contracts/[contractId] | GET/PATCH /admin/contracts/:id; GET/POST /admin/contracts/:id/documents; POST /archive |
| Audit | /admin/audit | GET /admin/audit-events |

All L only, no public partner registry. Optional public partnership information is separately approved editorial content, never an API projection of private records.

## Partners

Header Partners & contracts, Add partner. Table company name, type if provided, Prospect/Active/Inactive/Archived, date relationship began, contract count if DTO has summary, row action. Filter status/search via backend. No flashy corporate logo wall or invented sponsorship amounts. Partner create/edit dialog/form: name, type?, website (HTTPS), contact name/email optional, notes, state and relationship start if supported by editable DTO. Duplicate warning backend, no auto merge. Detail header with name/status and actions Add contract/Edit/Archive; 2 columns overview/contact/notes, contracts list with title, state and dates / expiry cue where real. On mobile stack. Archive confirm preserves contract history; audit.
 
## Contracts

Create from existing partner context: title, description?, effective/expiry dates (validate order), state, owner active leader?, renewal note. No signature workflow, payments, contract generation or legal status certification. Detail header status/date; display derived "expiry approaching" only if actual expiry date with clear date, no guarantee contract status. Metadata editable via version, recent auth if required; archive confirm retains documents.

Documents: version rows, name, size if provided, uploaded by/date if supplied, Download button and Add document. New upload binds existing contract ID via /files purpose CONTRACT_PDF, PDF only <=10MiB, private Blob grant → quarantine → READY. Attach READY fileId + version through contract documents endpoint; append immutable revision, don't overwrite older PDF. Show unauthorized/scanner unavailable/rejected states; no embedded external public link or client cache. Download authorized route, no persistent signed URL; re-check leader access, recent auth as required. Sensitive docs handled via attachment download rather than remote viewer. Archive doesn't make it public or erase history.

## Audit

Admin audit table filter action/resource type/date per contract, date/time EAT, actor ID or safe display name when API provides, action, resource type/id, request ID if useful. Row expandable safe metadata (only allowed fields; no raw tokens, applicant text, code/test case/contract contents), cursor pagination. Read-only. Don't make broken links for inaccessible archived targets. No edit/delete or claims of a global activity count if not provided. Appropriate empty state. Audit pages never exported publicly.

## Acceptance

- Leader manages partner records and private contract version uploads/downloads; status/date and archive clear.
- Nonleaders, revoked sessions and guessed file IDs cannot read any private partner/contact/contract/audit data, including through direct URL.
- File/security gates, stale conflict and recent auth understood; no unsupported financial/signature workflows or invented visible partner information.
