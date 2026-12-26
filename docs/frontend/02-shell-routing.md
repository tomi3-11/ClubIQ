# F02 — Application shells, routing and integration conventions

**Depends on:** F01, backend 01–03 (auth and admissions).  
**Work packages:** F02a layouts/navigation; F02b guards/identity; F02c shared data layer.

## Route topology

Use Next.js App Router route groups for layouts without URL leakage: (public), (auth), (account), (member), (admin). Actual routes below are page URLs, not API paths. Move existing compatible routes only deliberately; preserve redirects for old ClubIQ links if applicable.

| Experience | Route root | Authorization |
|---|---|---|
| Public | /, /programs, /roadmaps, /roadmaps/[slug], /sessions, /resources, /community, /partners, /cohorts, /register/[slug], /privacy | Anonymous browsing. Friday Studio registration requires a verified account. |
| Auth | /sign-in, /auth/check-email, /auth/error, /invite/accept | Auth.js callbacks on /api/auth/*, invite acceptance U |
| Account | /account, /account/applications, /account/applications/[id], /account/profile | Verified U, own settings and applications in the portal |
| Portal overview | /app | Verified U without membership sees Friday Studio registration or their application status. Active M sees the learning overview. |
| Student | /app/* | Active M, with C for cohort content and active enrolment for writes |
| Leader | /admin and children | Active L only |

F03–F10 list child routes. Use stable slugs for public and IDs for actual private resources per backend; validate path+resource ownership server-side. Do not mirror every API endpoint as a page. Route details may use tabs/drawers/sections; deep-link meaningful resources and selected filters via query params. No role-dependent pages under ambiguous public paths.

## Public shell

Use a centered header up to 1320px wide with the App Factory name and ClubIQ identity on the left. The review build uses typeset lowercase initials alongside the wordmark pending an approved brand asset. Set all public text in 'Space Grotesk', Arial, sans-serif.

**Home · Programs · Roadmaps · Sessions · Resources · Community · Partners** is the required order on desktop and mobile. Keep Sign in and Join cohort separate. For authenticated visitors, show My applications or Open ClubIQ with the server-authorized destination. Show Join cohort only for the published Friday Studio intake when registration is open and the privacy notice is available. Wednesday LeetCode and DSA requires no registration. Never redirect Join cohort to a different open cohort.

The seven links open /, /programs, /roadmaps, /sessions, /resources, /community and /partners. Keep the destinations in `public-links.ts`. Indicate the current page or section, including after Back and Forward. Footer links to student projects and industry experiences open /community#projects and /community#industry.

Use a labeled Menu disclosure at narrow widths. Close it on selection, outside focus or Escape and restore focus to Menu on Escape. Use a forest footer with the same approved destinations, cohort details, privacy notice and Back to top. Keep private data and unapproved contact details out of public navigation.

## Local role preview

The [local development app](LOCAL-DEMO.md) has a Demo mode switch across all four layouts. It opens the Member workspace and exposes Regular, Member and Leader choices. Switching replaces only the demo session. Turning it off returns to the previous login if still valid. Use normal authorization and landing routes. Never simulate recent verification. Production builds exclude the switcher and session endpoint. Test real sign-in separately with demo mode disabled.

## Shared workspace navigation

Both workspaces span the viewport. Anchor the sage sidebar to the left. Extend the sticky top bar to the right edge. Centre the main content within the remaining space and limit it to 1440px. Keep the page title, breadcrumbs and contextual action in the main content.

The desktop sidebar is 248px wide at default text size. Collapse it to a 76px rail with labels on hover and keyboard focus. Keep the current link visible on short screens. Store only the compact preference in the `clubiq-sidebar` cookie. Below 64rem, use a labelled Menu button and a drawer with full link labels. Close on navigation or Escape and restore focus when dismissed.

The header contains the sidebar control, the applicable cohort or workspace name, Find a page and Account. Use the same role and cohort links for the sidebar, drawer and page finder. Ctrl+K or ⌘K opens the finder outside form fields, code editors and other dialogs. Support filtering, arrow keys, Enter and Escape. Preserve unsaved-work warnings and restore focus when dismissed.

Show initials and the signed-in name when available. Include Account settings and My applications in the sidebar, drawer, page finder and Account menu. Keep Sign out in the menu and settings. Only active leaders can switch between workspaces. Preserve their selected workspace on account pages. The `workspace=member` preference grants no permissions.

## Restricted member overview

A verified regular user has Overview, Account settings and My applications. Show the Friday Studio prompt or the signed-in user's existing application for the published intake. Offer Start application only while registration is open and the current privacy notice is available. Keep cohort switching, reports, directory, learning and leadership links out of this view. Resolve membership on the server before loading protected data. Direct member links return regular users to /app.

## Member shell

- **Learn** — Overview, Roadmap, Sessions, Assignments, Progress.
- **Club** — Reports, Members.

Show eligible active and completed enrolments from /me/cohorts, preferring active enrolments. Mark completed cohorts read-only. Display a single selection as a label, and a switcher for multiple choices. Changing cohorts updates the URL. Members and Reports have their own club-wide scope. Without an eligible enrolment, offer Overview, Reports, Members and a link to explore Friday Studio.

The active overview prioritizes the next published session. If no session is scheduled, surface a saved draft or unstarted assignment when available. Only resume the current revision directly. Show deadlines in EAT, keep released assignments without deadlines visible after dated work, and count each submitted assignment once even during a retry. Completed cohorts show history without prompts to start work.

## Leader shell

Use the shared shell with the selected cohort and semester on scoped pages. The leadership overview shows enrolment, registration availability, pending applications, the next published session and links to review cohort work. Link directly to the selected cohort's progress and pending queue. Show the first five applications without implying a total.

- **Overview** — admin home.
- **Club** — Members, Invitations, Semesters, Cohorts, Applications.
- **Programme** — Roadmaps, Sessions, Assignments.
- **Operations** — Reports, Attendance, Partners & contracts, Audit.

No duplicate menu items for edit screens. Explicit breadcrumbs from context (e.g. Cohort / Sessions / Session). Use query/path scope not hidden global mutable local storage. Never allow a user to switch to a role they don't have. Leaders can administer all cohorts but use student submit actions only for themselves if enrolled.

## Identity and guards

Resolve the verified identity and membership server-side with Auth.js and the domain guards. After sign-in, respect a validated and authorized local return route. Otherwise regular users and active members land on /app, and active leaders land on /admin. Suspended or removed memberships retain only their own account pages. Refresh the server state on access denial or history restoration so revocation clears privileged data and stale edits.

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
