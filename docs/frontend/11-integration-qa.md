# F11 — Integration, page coverage and release QA

**Depends on:** relevant F01–F10 and backend 09; apply throughout.  
**Work packages:** F11a contract/role integration; F11b accessibility and visual QA; F11c release handoff.

This is a frontend specification, not authorization authority. API/services remain source of truth. Review repository's real contracts at implementation time; proposed paths are based on the backend spec previously delivered. If frontend needs a capability absent from backend, open a documented change request before building it. Do not hardcode data or add hidden admin routes to avoid inconvenience.

## Coverage matrix

| Backend capability | UI owner | Surface |
|---|---|---|
| Health/internal jobs | Infrastructure only | No public operational dashboard, no client calls; admin sees actual feature state/error only |
| Auth and profile | F02/F03 | Sign-in, email link, Google/GitHub, invite, profile/re-auth, logout |
| Club members/roles | F04/F06 | Minimal member directory, leader management/invites/status |
| Semester/cohort lifecycle | F06 | Semesters, cohort settings, share link, enrolments |
| Registration/application decisions | F03/F06 | Public register, own status, leader queue/review/reopen |
| Tracks/public roadmaps | F03/F07 | Catalogue, detail timeline, track/revision builder/publication |
| Pinned cohort learning/sessions | F04/F07 | Member roadmap, sessions, admin cohort assignment/scheduling |
| Reports/files | F04/F08/F05/F10 | Reader, editor, exports, role-scoped attachments |
| Attendance | F04/F08 | Own records, actual roster/batch edit |
| Assignments | F04/F05/F09 | List/detail, authoring, work, deadline/attempt states |
| Evaluation | F05/F09 | Monaco sample/custom runs, final grade, hidden suite editor, retry |
| Progress | F04/F09 | Own progress and leader scoped summary |
| Partners/contracts | F10 | Partner/contract records and private doc revisions |
| Audit | F10 | Leader-only audit list |

## Role journeys for end-to-end tests

1. Public visitor: Home → public LeetCode or App Factory roadmap → open cohort → register link. Expand week, use mobile track switcher, view actual dates. Unpublished revision not accessible.
2. Applicant: sign in via personal email/Google/GitHub, application pending, own status, edit while open, withdraw, rejected/approved. USIU email, wrong invite, expired magic link and closed window states. Direct /app or /admin access blocked if not active member.
3. Leader: create semester/cohort, publish/open, review and approve exactly once, invite and role/status transitions with recent auth; capacity/race conflict; decision persisted despite email failure.
4. Active student: correct cohort + two tracks, session/assignment, file upload and manual project review, code sample/custom and graded run, reload async result, see actual progress and private attendance/report. Other students' IDs and cohort content denied.
5. Historical and revoked: completed enrolment read only; suspended/removed membership no private access; withdrawn cohort hidden/inaccessible; menu updates and private caches cleared after denied API. Leaders switch only to own student workflow, cannot impersonate.
6. Curriculum: draft week order/template edit, preview, publish revision, newer revision does not change pinned cohort, reschedule/cancel/extra Sunday session; link reports and assignments intact.
7. Report: draft/edit attachments, publish COHORT/CLUB/LEADERS visibility, authorized member reads current revision, export PDF/MD single/collection, unpublish and preserve revisions. No member exports or guessed blob access.
8. Attendance: missing row unrecorded; save group selected statuses, conflict correction, own history only.
9. Review: create assignment and hidden tests, publish only with real enabled evaluator, attempts and deadline validated; manual score/reason, evaluation outage not zero, retry immutable snapshot and no hidden leakage. 
10. Partner: create/edit, upload private PDF (scanner gate), retrieve old version, archive, access revoked; audit safe event. 
11. Failures: loading, empty, 401/403/404/409/422/413/429/503, offline, session expiry, quota, unsaved form, concurrent edits, no false success. Test repeated submit and refresh.

Use fixtures for test/dev only; Playwright role scenarios with isolated DB/seed identities and mocked external providers when needed, real providers in staging smoke. Never seed fake production metrics or demo submissions.

## Accessibility & responsive checklist

- Target WCAG 2.2 AA: semantic landmarks, skip link, one H1 and sequential headings, labels/aria-describedby, proper table headers, visible focus (including lime/forest), sufficient contrast in all real component colors, 44px comfortable targets, no color-only states.
- Keyboard test public navigation, accordion, filters, sidebar drawer, modal focus restore, reorder up/down, Tiptap toolbar, Monaco fallback, upload and grading form. Touch test small screens. Dialogs do not trap users without escape/cancel; no toast-only errors.
- Screen reader announces errors at relevant field, run status/save/approval outcomes via live regions, status accessible names, actual alternative text for images. Chart/progress includes textual value and data scope. 
- 360, 390, 768, 1024, 1440px, 200% zoom. Inspect longest real title, name, email, code line, long feedback, multi-line headings, empty filters, responsive table, reduced motion. No page horizontal scroll; code/table may scroll inside labelled regions. Don't make mobile editor unusably narrow.
- Keep rendering calm: skeletons preserve height, content not shifted by font loads, only purposeful animation, no spinners for already cached content, avoid excessive dashboard cards. Use output escaping in console and sanitized rich-text; test malicious content, unsafe URLs and private file access.

## Performance and integration

- Server render public read projections where appropriate, cache only public, invalidate on publication. Private page guard before rendering; no private payload in shared CDN or static generated HTML. 
- Lazy load Monaco, Tiptap and heavy PDF/preview tooling only on editor/review routes. Optimize approved photography with responsive sizing and next/image if appropriate, avoid redundant hero images. Use self-hosted fonts and subset where approved. Do not load judge provider credentials, hidden tests or entire roster in bundles. 
- Minimize chained fetches; parallelize independent authorized reads with capped request counts. Do not fetch every cohort to compute metrics. Use cursor pagination, bounded polling, server filters, route-level loading and error boundaries. Test cold/warm Nairobi latency using backend targets; no guarantee all interactions instant. 
- Upload and evaluator feature gates must actually reflect server availability. If a gate isn't exposed in safe DTO, handle server 503 clearly and raise a backend contract issue; don't invent client flag configuration that bypasses gate. 
- Run lint, typecheck, unit/component tests, role route integration, end-to-end journeys, production build. Test real deployment auth callback, Resend magic link, applicant approval, Blob scan/active access, Judge0 actual sandbox and retries with staging accounts. Review public and private routes after real deploy, not only dev mock.

## Visual acceptance

Compare public pages beside the supplied reference qualitatively: warm near-white canvas; forest typographic hierarchy; lime purposeful emphasis; sage panels; ordered week accordions; readable editorial structure. Ensure internal app remains cohesive while original in layout; no duplicate demo banner, fake logo/photos or hardcoded example curriculum. Compare screenshots of member dashboard, code workspace, admissions queue/detail, report editor, attendance roster and partner contract detail at desktop/tablet/mobile with filled/empty/error states. Fix clipping and overlap. Use approved content and actual DTOs, not screenshot text as data.

## Release definition of done

All MVP routes discoverable from appropriate navigation and direct links, all required CTAs wired or explicitly unavailable with reason, no TODO controls or fake successes. Backend/role integration passing, user data safe, admin workflows and mobile student submissions reviewed. Document remaining choices, actual routes and tested commands in IMPLEMENTATION.md before next task; do not mark complete merely because layout looks good.
