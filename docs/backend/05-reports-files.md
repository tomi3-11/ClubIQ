# Phase 05 — Files, session reports and attendance

**Depends on:** 04.  
**Owns:** private uploads, editorial report content, exports, attendance.  
**Work packages:** 05a private storage; 05b report drafts/publication; 05c PDF/Markdown; 05d attendance.

## Private file service (shared by reports, assignments and contracts)

Use Vercel Blob private store; DB records control authorization. Never publish direct persistent blob URLs or accept a client-supplied blob key as proof of ownership. Upload directly from the client using a one-time, short-lived authorized upload grant; backend handles a trusted SDK completion callback and verifies object metadata. If direct upload cannot be configured safely in dev, use strictly limited server uploads; production must respect runtime request limits.

`files`: id, uploader_user_id, purpose REPORT_IMAGE / STUDENT_REPORT / CONTRACT_PDF, intended_resource_type, intended_resource_id, storage_key unique, safe_original_name, mime_type, size_bytes, content_hash nullable, state ALLOCATED / QUARANTINED / READY / REJECTED / DELETED, expires_at nullable, created_at, updated_at. The final resource must already exist (e.g. report or draft submission); bind grant to it before accepting bytes.

- Allow PDF <= 10 MiB for report/contract; JPEG/PNG <= 5 MiB for report images. No executable files, HTML, SVG, archives, Office macros or arbitrary URLs. Validate extension, declared MIME, actual bytes/signature, size, association and upload state; sanitize filename and serve using safe Content-Disposition, nosniff and private/no-store.
- Uploaded object initially inaccessible; quarantine until content validation and approved scanning policy pass. For production, select a trustworthy malware scanning integration or equivalent documented security control before accepting third-party PDFs. If not available, keep file upload disabled rather than pretend it is safe. Keep scans isolated, size/time bounded, and do not send contracts to an unapproved public scanner. Never interpret or execute document content. Reject invalid/unscanned files from attachment and download operations.
- Report images are private and serve only through authorized read; PDF/contract downloads attachment by default. Use authorized streaming, or short-lived scoped signed GET if supported, never a public link. Authorize each access against current resource visibility, ownership and membership; uploader does not gain indefinite read rights after revocation.
- Only eligible draft attachment operations; attaching a file checks READY, intended resource and actor permissions. Keep referenced files for historical revisions; delete expired unattached grants/blobs via bounded maintenance job, and preserve linked files under retention policy.
- Completion callback verified according to storage SDK; unexpected key, size, duplicate event or stale grant handled idempotently. No arbitrary server-side URL fetch.

## Reports

Each completed or planned club session may have one session report, authored/edited by leaders. Separate general club-wide reports are supported (annual/semester recap). Members can read published reports for their enrolled cohort or club-wide reports. Private reports remain leader-only, whether published or not. Public report publication is out of scope.

| Table | Fields beyond shared columns |
|---|---|
| reports | session_id nullable FK unique, cohort_id nullable FK, semester_id nullable FK, author_user_id, kind SESSION / GENERAL, visibility COHORT / CLUB / LEADERS, current_published_revision_id nullable FK, archived_at nullable |
| report_revisions | report_id FK, revision_number, state DRAFT / PUBLISHED, title, summary, content_json, authored_by_user_id, published_at nullable |
| report_revision_files | revision_id FK, file_id FK, alt_text nullable, position; unique (revision_id,file_id) |
| attendance | session_id FK, user_id FK, status PRESENT / ABSENT / EXCUSED / LATE, recorded_by_user_id, note nullable |

Session report derives cohort and semester from session; COHORT visibility requires cohort. General reports can have semester/cohort scope or be club-wide. Protect restrictive source: members must never read draft report even if related session published. When changing access from leaders/cohort to club-wide, require explicit leader choice and audit. Session report attachment authorization follows individual report visibility and the currently published revision for member reads; draft access leaders only.

- Tiptap-compatible structured JSON document with allowed paragraph, heading, list, blockquote, code, link, image/file reference nodes; no embedded scripts, iframe, raw HTML, external images or untrusted remote rendering. Validate node schema, URLs and length/depth (initial max 256 KiB JSON), render safe output; server owns document validation. Blog-style storage supports title, summary, body, links, images and structured optional agenda/takeaways sections via headings.
- New report creates draft. Draft edits use version. Publishing freezes a revision and updates pointer transactionally. Clone to edit published content; never mutate historical revision. Restrict unpublish/archive and invalidate relevant access/caches.
- Export one report as PDF or Markdown; selected revision or current published revision. Include title, author display name (if allowed), session/date/topic, body, attached image captions and actual relevant attendance totals if leader requests. Render from validated JSON with server-controlled templates, no browser execution/remote fetch. For PDF embed local fonts; support readable page breaks. For Markdown export use safe links/text and image captions (no permanent private URLs).
- Leader may export a date/semester/cohort filtered collection as a combined PDF or Markdown (cap 20 reports, bounded rendered pages/bytes/time; over limit -> 422 select smaller range). This isn't a generated annual report; it is an ordered export of stored reports.
- Attendance per session/user unique; only eligible roster for that session's cohort at recording time (leaders may record eligible attendees; exceptions require explicit enrolment/recorded reason). Missing attendance row = unrecorded, not ABSENT. Bulk upsert in one transaction, with expected versions for existing rows. Leader can correct with audit. Members see own records, not others'.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| POST | /files | C-active/L as applicable | purpose, intendedResourceType/Id, originalName, mimeType, sizeBytes; 201 allocated file ID and upload grant |
| POST | /files/upload | authenticated SDK flow | Generate authorized token or trusted completion; verify grant/callback |
| GET | /files/:id | resource policy | State + safe metadata, no internal URL/key |
| GET | /files/:id/download | resource policy | READY bytes/short signed URL; no-store |
| DELETE | /files/:id | owning permitted draft actor/L | 204 only unreferenced or detachable draft; preserve published/history refs |
| GET | /reports | M/L | Published authorized reports; L all incl drafts, filter cohort, semester, session, date |
| GET | /reports/:id | M/L | Current published allowed revision; L may access private metadata |
| POST | /admin/reports | L | kind, sessionId? or cohortId?/semesterId?, visibility, title, summary, contentJson |
| PATCH | /admin/reports/:id | L | visibility, version (audit); scope immutable once linked |
| GET | /admin/reports/:id/revisions | L | List revisions |
| GET/PATCH | /admin/report-revisions/:id | L | Full revision / draft title, summary, contentJson, fileIds, version |
| POST | /admin/reports/:id/draft | L | Clone current published revision; one draft |
| POST | /admin/report-revisions/:id/publish | L | version; freeze/publish |
| POST | /admin/reports/:id/unpublish | L | version; clear pointer |
| POST | /admin/reports/:id/archive | L | version |
| GET | /admin/reports/:id/export | L | format=pdf/md, revisionId?, includeAttendance?; downloadable bytes |
| GET | /admin/reports/export | L | format, semesterId?/cohortId?/from?/to?, optional includeAttendance; published nonarchived only, bounded export |
| GET | /admin/sessions/:id/attendance | L | Roster and records incl unrecorded |
| PUT | /admin/sessions/:id/attendance | L | records [{userId,status,note?,version?}]; bounded atomic upsert |
| GET | /me/attendance | M | Own allowed historical records; filter cohort/track |

No public file/report routes. Return distinct file-state errors for owner only; other users get 404. /files authorization delegates to purpose-specific module; student report uploads only become enabled after 06, contract PDF after 08.

## Acceptance criteria

- Private storage upload cannot be requested for another member's submission, guessed report ID or arbitrary storage path. Invalid/unscanned file inaccessible; expired and duplicate callbacks safe.
- Blog report draft, publication, correction by revision and unpublish work; draft content and files never appear in member response.
- PDF/Markdown exports reflect selected revision and handle special characters/long body; no private links or unsanitized markup in exports; collection size limit enforced.
- Leader can record attendance for actual session roster, correct it and export totals; students see only own results. No row means unrecorded, not absent.
- Cross-cohort report/file access and regular-member export/admin requests are denied.
