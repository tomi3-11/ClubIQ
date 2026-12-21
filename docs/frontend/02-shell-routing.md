# F02 — Application shells, routing and integration conventions

**Depends on:** F01, backend 01–03 (auth and admissions).  
**Work packages:** F02a layouts/navigation; F02b guards/identity; F02c shared data layer.

## Route topology

Use Next.js App Router route groups for layouts without URL leakage: (public), (auth), (account), (member), (admin). Actual routes below are page URLs, not API paths. Move existing compatible routes only deliberately; preserve redirects for old ClubIQ links if applicable.

| Experience | Route root | Authorization |
|---|---|---|
| Public | /, /roadmaps, /roadmaps/[slug], /cohorts, /register/[slug] | Anonymous; register submit U |
| Auth | /sign-in, /auth/check-email, /auth/error, /invite/accept | Auth.js callbacks on /api/auth/*, invite acceptance U |
| Account | /account, /account/applications, /account/applications/[id], /account/profile | Verified U, own applications |
| Student | /app and children | Active M; C for cohort content, active enrolment for writes |
| Leader | /admin and children | Active L only |

F03–F10 list child routes. Use stable slugs for public and IDs for actual private resources per backend; validate path+resource ownership server-side. Do not mirror every API endpoint as a page. Route details may use tabs/drawers/sections; deep-link meaningful resources and selected filters via query params. No role-dependent pages under ambiguous public paths.

## Public shell

Centered full-width header within 1320px, approved mark + App Factory / ClubIQ identity on left; Home, Roadmaps, Cohorts on right, Sign in outline or text, Join cohort primary if registration open. Signed-in user sees Open ClubIQ or My applications based on role. Reference's demo chooser and browser chrome are not part of product. Mobile header uses icon-labeled accessible menu with same links, not horizontally scrolling links. Sticky optional but never obscures focused headings/anchors. Footer forest block with white text, useful links (roadmaps, cohorts, privacy notice, approved contact only); no fake contact links or repeated slogan.

## Member shell

Desktop sidebar (248px) on pale canvas, brand and optional cohort switcher at top, selected item forest background or subtle sage with forest leading indicator. Groups:

- **Learn:** Overview, Roadmap, Sessions, Assignments, Progress.
- **Club:** Reports, Members.
- Bottom: My applications, Profile/Sign out; leader who is also a member can switch to Leader workspace.

Cohort switcher lists eligible active/completed enrolments from /me/cohorts, active preferred; select writes URL query (or cohort path), no all-cohort privileged query. Show completed label/read-only; withdrawn listed only if appropriate with no selectable private content. If no active enrolment, still show directory and club-wide reports allowed to M and other eligible history; disabled/empty learning routes with actionable apply link. Member navigation may omit unavailable actions, but public/applicant status remains accessible. Mobile: topbar with menu, current cohort switcher and account menu; sidebar offcanvas with focus handling and close after nav.

Member header: page breadcrumb or short section title, active cohort label, account menu. No fake notification bell. Content wide and functional, no hero photo on every page.

## Leader shell

Same family and brand, left sidebar with dark forest brand panel or sage background rather than all-dark dashboard; selected nav forest with inverse text. Scope selector shows chosen cohort and semester (admin lists can choose all where actual APIs support it). Main header title + real primary action + compact filter bar. Groups:

- **Overview** — admin home.
- **Club** — Members, Cohorts & semesters, Applications.
- **Programme** — Roadmaps, Sessions, Assignments.
- **Operations** — Reports, Attendance, Partners & contracts, Audit.
- Account menu — Profile, Sign out, switch to member experience (if active member).

No duplicate menu items for edit screens. Explicit breadcrumbs from context (e.g. Cohort / Sessions / Session). Use query/path scope not hidden global mutable local storage. Never allow a user to switch to a role they don't have. Leaders can administer all cohorts but use student submit actions only for themselves if enrolled.

## Identity and guards

Get trusted principal server-side (Auth.js + domain guards), minimal /me DTO for shell, no private data fetched prior to guard. U without M goes to /account/applications; member /app, leader /admin by default. If returning from sign-in, allow only local validated return destination after authorization. Suspended/removed -> applicant/account status or access-denied, never protected workspace. If member revoked while page open, API 403/404 removes sensitive cached UI, shows clear message and route to allowed account page; do not retain stale optimistic data.

Backend supplies authoritative permissions; menu visibility is convenience, not security. On private route unauthorized request redirect unauthenticated to /sign-in with safe return path, authenticated disallowed to appropriate forbidden or not-found page (avoid leaking object existence). Protect page/RSC/server actions/route handlers and API data. No client-only role checks or static admin HTML with secrets. Session state not stored in localStorage.

## Data integration contract

Use typed DTOs aligned to backend spec and actual repository. API paths in docs relative to /api/v1, Auth.js /api/auth/*. JSON success {data,meta}, error {error:{code,message,requestId,fieldErrors?}}, file downloads non-JSON. For initial render, use authorized server domain/read services or appropriate route fetch; no unnecessary loopback if same app. Client mutations call handlers/API, required version and idempotency. Existing repository toolkit first; proposed TanStack Query for cache/refetch on interactive lists and runs if appropriate, React Hook Form + shared Zod for complex forms; no duplicate global client state. Keep URL filters, server query and pagination synchronized. Invalidate affected scoped reads only on confirmed mutation.

- GET is safe read (no run/grade/approve via GET); mutation status exact, pending disables repeated click, preserve idempotent retry key for the same payload. Don't call internal job endpoints.
- No stale cross-cohort query reuse. Private cached data scoped to identity, role, cohort and filters; clear on logout/role change, never persist private query cache on device. Public projections may cache per backend public policy.
- Optimistic updates only reversible low-risk UI state (accordion, filter), not admission/role/grade/publish/finalize. Show real status from response; refetch after changes.
- 401 sign-in/retry safe return; 403/404 safe access loss/not found; 409 conflict/stale version -> refetch and offer reload or copy unsaved work, never overwrite; 422/400 map field errors to form; 413 limit; 429 Retry-After countdown and explicit retry; 503 offline/provider unavailable with retry and preserved draft input.
- Loading skeleton respects layout; empty true state distinct from error. Table pagination only uses cursor and actual counts. Dashboards compute summaries from accessible fetched rows (label partial lists) or existing real summaries; never pretend a page count is total. Missing aggregate needs backend change request, not fake metric.
- Sensitive code, test data, applicant details, contracts, tokens and student grades must never enter public caches, analytics or client console. Do not expose hidden tests from even admin generic submission DTOs. Only authorized test-management page gets them.
- Dates show Africa/Nairobi (EAT) and date/time together for deadlines. Convert local input explicitly to UTC on write; backend evaluates time and permissions. Display long ISO values via readable format, not raw.

## Acceptance

- Each role lands on correct page and only authorized navigation; direct URL and API requests tested with applicant, member in cohort A/B, leader, suspended and completed member.
- Page map has keyboard reachable nav, active states, mobile dialog with focus, 360px no clipped main layout.
- Shared auth/data/error components used by later pages, no mock success or empty-state conflation; private data not cached across users.
