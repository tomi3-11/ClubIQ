# F08 — Leadership reports, rich-text editor and attendance

**Depends on:** F07, backend 05.  
**Work packages:** F08a reports library/editor; F08b publishing and export; F08c attendance.

## Pages

| Page | Route | API (relative /api/v1) |
|---|---|---|
| Report library | /admin/reports | GET /reports (L), POST /admin/reports |
| Create report | /admin/reports/new?session=[id] | POST /admin/reports |
| Report overview/revisions | /admin/reports/[reportId] | GET /reports/:id, PATCH /admin/reports/:id, GET /admin/reports/:id/revisions, POST /draft, /unpublish, /archive |
| Report editor | /admin/reports/[reportId]/revisions/[revisionId] | GET/PATCH /admin/report-revisions/:id, POST /publish |
| Export controls | /admin/reports or /admin/reports/[reportId] dialog | GET /admin/reports/:id/export, GET /admin/reports/export |
| Attendance index | /admin/attendance?cohort=[id] | GET /cohorts/:id/sessions |
| Attendance roster | /admin/sessions/[sessionId]/attendance | GET/PUT /admin/sessions/:id/attendance |

Report UI serves leaders only; member reader separate in F04. Reports are not public posts. Session report one per session; general club-wide reports optional. If session already has report, "Open report", not duplicate create.

## Library

Choose compact editorial list/table (title, kind Session/General, cohort/session, date, visibility, current revision state, last edited if returned). Optional card reading layout on wider screens if useful, not duplicate display. Filters actual cohort, semester, session, date; draft/publication filter client-scoped only if API supports or explicitly labels loaded rows. CTA "New report"; in session context choose session prefilled. Row actions Open / Export / Archive where allowed. Export collection dialog uses filters and backend cap. Need correct distinction: report published internally vs roadmap published publicly.

## Editor — blog-style studio

New form chooses report kind and scope, title, summary, visibility (Cohort, Club, Leaders only), optionally session ID derived from context. For general report choose cohort/semester where appropriate; explain scope immutable once linked. Save creates actual draft first; image upload requires existing resource ID. Layout:
- Top compact app header: breadcrumb, title/status, version, save indicator, Preview, Publish (only draft), More actions. Not a marketing page.
- Main clean writing canvas centered max 820–960px, title and one-line summary, Tiptap toolbar stick within editor region (paragraph/headings, bold/italic if allowed by backend schema, lists, quote, code block, safe links, image attachment, undo/redo). Only allow actual backend rich-text nodes/marks, no raw HTML, embed scripts, remote images or external rendering. Use keyboard names/shortcuts and accessible toolbar; prevent toolbar overflow via grouped menus.
- Content document with comfortable body type, headings and meaningful spacing. Optional templates as local content insertion (session summary, topics, agenda, activities, evidence, feedback, next steps) using permitted headings only; don't mandate boilerplate or fabricate attendance totals.
- Context rail on desktop ~300px: linked session/cohort/semester, visibility and description, author, revision history, attachment states. Tablet/mobile collapse into drawer/accordion; writing area full width.
- Image upload uses Phase 05 purpose REPORT_IMAGE bound to draft report; JPEG/PNG <=5MiB. Show alt text field and caption if allowed; progress/quarantine/READY/rejected. Attach only READY via fileId and validated rich-text reference; no unapproved image URL. Remove draft reference only; preserve prior revisions. Private file download/preview authorized. If scanner gate disabled, clear disabled explanation.
- Explicit Save draft + serialized autosave when appropriate (1.5s debounce, version returned, navigation guard); validation max 256KiB/allowed nodes, stale conflict preserve work/offer reload. Render preview from same sanitized reader component within L-only view, no public share.
- Publish confirmation describes audience, linked session and immutable revision; only ready content. Success updates current published pointer. Clone published revision into new draft for changes. View read-only prior revisions; unpublish clears member access, archive retains history; confirmation. Changing access to Club explicitly confirms broader member audience.

## Reports export

On report header/menu "Export" opens dialog: format PDF or Markdown, choose permitted revision (default current published), include attendance totals optional for linked session. Export collection from library with semester/cohort/from/to filters, PDF/MD, optional attendance, actual cap <=20 (server validates). Do not implement DOCX, invented CSV or generated polished annual report. Download non-JSON response in authenticated context; show preparing state and actual completion/error, use server filename safe; preview optional browser PDF viewer if authorized. 422 oversized collection -> narrow selection, no silent truncation. No public URL, signed links short-lived only when server allows. Member reader no export action.

## Attendance

Index select actual cohort/track/date, list sessions with detail links; no global attendance totals unless backend returns. Roster page session title/date/status, Save attendance, table student name and status segmented control/dropdown (Present / Absent / Excused / Late, Unrecorded when no persisted row). Show optional note per student in row expand/drawer; no compulsory note unless server requirement. Only actual roster; unrecorded not marked absent. Bulk local "Mark selected present" permitted UI operation into one atomic PUT: do not send mutation until Save, require explicit row selection, never fabricated attendees. Version for existing rows, changed records only or actual backend contract; before save show actual number of changes, conflict refresh and review not overwrite. Counts from loaded eligible roster only, labeled; no missing-data attendance rate. Mobile table row cards with status control and note. After save update real rows/audit; no claim attendance recorded before success. Member sees own history F04.

## Acceptance

- Blog-style editor supports structured text, safe attachments, save/publish/revise/unpublish without leaking drafts, accurate audience label.
- Leader can export PDF/Markdown single/collection with proper scope, error on oversized, real download; nonleader denied.
- Roster status and notes editable on phones and keyboard, batch save version conflict handled, missing row unrecorded; student privacy maintained.
