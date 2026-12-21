# F06 — Leadership overview, membership and cohort admissions

**Depends on:** F02–F03; backend 02–03.  
**Work packages:** F06a dashboard/directory/invites; F06b semesters and cohorts; F06c application review/enrolment.

All routes L only. Standard page: breadcrumb, concise H1, actual main action, filter bar, table/card rows, contextual drawer or deep-linked detail. Avoid marketing titles, decorative metrics, fake notifications or bulk actions without APIs.

## Pages / integration

| Page | Route | API paths relative to /api/v1 |
|---|---|---|
| Overview | /admin | /me, /admin/cohorts, selected cohort application/session/progress lists as implemented |
| Members list | /admin/members | GET /members (L DTO), /members/:userId |
| Member detail | /admin/members/[userId] | GET /members/:userId; PATCH /admin/members/:userId/role and /status |
| Invites | /admin/members/invites | GET/POST /admin/member-invites; POST /admin/member-invites/:id/revoke |
| Semesters | /admin/semesters | GET/POST /admin/semesters; PATCH /admin/semesters/:id |
| Cohorts | /admin/cohorts | GET/POST /admin/cohorts |
| Cohort create | /admin/cohorts/new | POST /admin/cohorts, semesters |
| Cohort workspace | /admin/cohorts/[cohortId] | GET/PATCH /admin/cohorts/:id; POST /admin/cohorts/:id/transition |
| Enrolments | /admin/cohorts/[cohortId]/enrolments | GET/POST /admin/cohorts/:id/enrolments; PATCH /admin/cohorts/:id/enrolments/:userId |
| Applications queue | /admin/applications?cohort=[id] | GET /admin/cohorts/:id/applications |
| Review | /admin/applications/[applicationId] | GET /admin/applications/:id; POST /decision or /reopen on same path |
| Cohort progress | /admin/cohorts/[cohortId]/progress | GET /admin/cohorts/:id/progress (when backend 06 ready) |

Cohort workspace links to pinned roadmaps, sessions, assignments, reports and progress in later phases. All scope-specific URLs preserve actual cohort ID.

## Overview and member management

Overview top selected cohort (or All for supported list only). Feature an active cohort card with lifecycle, registration open/closed and "Manage cohort". Useful action list pending applications, next session, review work, draft reports, expiring contracts only as backend supplies scoped data; link to relevant pages. Counts only authorized summary totals; do not compute totals from partial paginated pages. No cohort → CTA create semester/cohort. Mobile stack, no tiny widgets.

Members header Invite member, tabs All / Leaders / Members, filters status/search where backend accepts, cursor list. Table name/avatar initial, verified email (L only), role, status, joined date if supplied, enrolment summary, actions. Detail two sections: identity/status, cohort history; email not editable from admin (verified identity). Invite dialog personal email, explains approval is separate from cohort access; issue invite -> show actual invite state, not token or false mail receipt. Invites list pending/accepted/revoked/expired, expiry, email, revoke confirm with version. Copy registration link is separate from member invite; never display raw invite token.
Role changes in dedicated actions Promote to leader / Change to member; status Suspend, Remove, Restore with precise consequences. Reauthenticate when required, then confirm. Last active leader error clear, don't optimistically demote/remove. Removing user revokes protected access and withdraws active enrolments while preserving history, not permanent user deletion. Audit event implicit, no hard delete. Suspension retains enrolment but blocks access; restoration does not recreate withdrawn enrolment.

## Semester and cohort management

Semester list cards/table: name, date range, lifecycle. Create/edit modal or form name, slug, dates, status, version. Cohort list filters semester/lifecycle/registration status if supported; row name, semester, date range, registration state, capacity/admin counts if provided, lifecycle. New cohort form: semester, name, public slug, description, start/end, registration window, enabled switch, optional capacity. Validate date order and numeric constraints. Draft save doesn't publish. Slug stable after publish.
Cohort detail uses Overview / Enrolments / Roadmaps / Sessions / Progress links as available. Overview two-column main form and summary: lifecycle and dates, registration settings, capacity/actual count from backend, preview public info from authorized DTO. Explicit controls Publish (DRAFT→UPCOMING), Activate, Complete, Archive, enable/close registration independent of lifecycle. Confirmation describes actual impact on active enrolments/historical access. Copy public registration URL only for published accessible cohort; real local /register/[slug] and copy feedback after success. Do not display actual public page data from draft as published. Do not expose capacity/applicant counts publicly.
Enrolments table active/completed/withdrawn, identity, enrolled date, provenance if returned; direct enrol select from eligible active members (paginated member search; verify server), optional note. Status change/restore via permitted transition + reason and version. Active capacity check; completed history read-only except backend allowed management. No implicit approval of applicant through arbitrary membership editing.

## Admissions queue / review

Use a focused inbox-like interface: sticky cohort scope and status filter Pending / Approved / Rejected / Withdrawn, search supported by backend; table name/email, programme, submitted date, status, review link. Count only returned totals. On wide desktop selected row may open a detail drawer (URL /admin/applications/[id] for refresh/deep link); on mobile full page. No auto approve when opening. No unimplemented bulk approve/reject.
Review layout:
- Header name, cohort, state, verified email, submission date.
- Main application body: programme, year if present, motivation, personal confirmation and privacy version/date from DTO; no extra PII.
- Side decision panel: pending Approve/Reject, internal reviewer note clearly "Only leaders can see this", separate optional message to applicant. Approval confirmation explains one membership and enrolment; if suspended/removed must explicitly restore first, capacity conflict visible. Reject confirmation notes no new membership; review notes never shown to students. Submit expected version/idempotency; refetch queue and /me-related scoped data after success. If notification deferred do not claim "Email delivered"; application decision authoritative.
- Approved/rejected/withdrawn show actual decision, timestamp, reviewer, public message/internal note appropriately. Reopen only rejected/withdrawn with reason, version and confirm; no undo-approved button. Enrolment withdrawal handled separately.
- 409 stale another leader decided, load current result; preserve local reviewer note if safe. If cohort closed, pending applications still reviewable before cohort completed/archived; UI derives action from lifecycle and backend.

## Acceptance

- Leader can invite/remove/status/role-manage with recent auth and last leader invariant; normal member sees no admin URL/data.
- Create semester/cohort, publish/open, copy registration link; approve verified applicant and check membership/enrolment; reject and audited reopen; capacity and stale decisions clear.
- Application PII stays admin-only, internal note excluded from applicant page. No fake metrics or mail delivery success. Mobile review is efficient, table keyboard-accessible.
