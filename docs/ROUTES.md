# ClubIQ route map

ClubIQ serves pages and APIs from the same Next.js app. Browser routes use paths such as `/roadmaps/[slug]`. The corresponding API routes use `/api/v1`, such as `GET /api/v1/public/roadmaps/:slug`. Auth.js owns `/api/auth/*`. Query strings in page examples select context within the same page.

The first table lists local entry points. The frontend implementation handoff records which routes are available. The mapping and API catalogue below describe the product and its data dependencies.

## Running locally

| Layer | Route | Use |
| --- | --- | --- |
| Frontend | [`GET /`](http://localhost:3000/) | ClubIQ landing page with previews of published roadmaps and open cohort registration. |
| Frontend | [`GET /programs`](http://localhost:3000/programs) | Learning approach, expectations, timetable and assessment. |
| Frontend | [`GET /roadmaps`](http://localhost:3000/roadmaps) | Interactive curriculum and published roadmap catalogue. |
| Frontend | [`GET /sessions`](http://localhost:3000/sessions) | Upcoming sessions and semester timetable in East Africa Time. |
| Frontend | [`GET /resources`](http://localhost:3000/resources) | Searchable roadmaps and practice guides. |
| Frontend | [`GET /community`](http://localhost:3000/community) | Student projects, 2026 accomplishments and industry experiences. |
| Frontend | [`GET /partners`](http://localhost:3000/partners) | Ways to contribute and editable proposal templates. |
| Frontend | [`GET /cohorts`](http://localhost:3000/cohorts) | Published cohorts with an open-registration filter. |
| Frontend | `GET /roadmaps/[slug]` | Published roadmap with expandable weeks and resource links. |
| Frontend | `GET /app?cohort=[id]` | Member overview with sessions, deadlines and progress for an eligible cohort. |
| Frontend | `GET /app/reports` and `GET /app/members` | Authorized reports and the member directory. |
| Backend | [`GET /api/v1/health`](http://localhost:3000/api/v1/health) | Public liveness. |
| Backend | `POST /api/v1/internal/jobs/drain` | Scheduler-only job dispatch, authenticated with a bearer secret. |

The development preview serves the same app on port 3100. Use port 3000 to check production-mode behavior.

## Frontend pages and their planned APIs

API paths in the tables below are relative to **`/api/v1`**, except where the full `/api/auth/*` path appears. A page can use the same authorized service directly during server rendering. Parameters in brackets belong to the frontend URL. Parameters prefixed with a colon belong to the API.

### Public, sign-in and account

| Frontend page | Backend reads and actions |
| --- | --- |
| `/` | Loads published roadmap and cohort previews through the shared backend services. |
| `/programs` | Reads the public schedule, published programme roadmaps and Friday Studio registration status. |
| `/roadmaps` | Uses `GET /public/roadmaps` and `GET /public/roadmaps/:slug` services for published weeks, track choices and catalogue pagination. |
| `/roadmaps/[slug]` | Uses the public roadmap service behind `GET /public/roadmaps/:slug`. |
| `/sessions` | Reads published Spring schedule slots and matching public roadmap weeks. Supports `?track=studio` and `?track=dsa`. |
| `/resources` | Uses public programme roadmaps and editorial guides tied to published topics. |
| `/community` | Approved historical highlights and team projects. Direct links use `#projects` and `#industry`. |
| `/partners` | Editorial contribution ideas and a browser-only proposal editor. No partner registry reads or submissions. |
| `/cohorts` | Uses the public cohort service behind `GET /public/cohorts` for listings, registration status, and filtering. |
| `/register/[slug]` | `GET /public/cohorts/:slug`, `GET /me`, and `GET /me/applications`. Submit with `POST /cohorts/:cohortId/applications`. |
| `/sign-in` | Auth.js sign-in under `/api/auth/*`. |
| `/auth/check-email` | Shows the Auth.js email-link flow state. Resend is called server-side. |
| `/auth/error` | Shows a safe error from the Auth.js flow. |
| `/invite/accept` | `POST /member-invites/accept` after verified sign-in. |
| `/account` | `GET /me` routes sign-in to the authorized portal. |
| `/account/applications` | Own application history from `GET /me/applications`. |
| `/account/applications/[id]` | `GET/PATCH /me/applications/:id`, `POST /me/applications/:id/withdraw` |
| `/account/profile` | Account settings use `GET/PATCH /me` and Auth.js sign-out under `/api/auth/*`. |
| `/privacy` | Approved privacy notice matching the configured version. |

### Member workspace

| Frontend page | Backend reads and actions |
| --- | --- |
| `/app` without membership | `GET /me`, the published Friday Studio cohort and the user's own application for that intake. |
| `/app?cohort=[id]` for active members | `GET /me`, `GET /me/cohorts`, `GET /cohorts/:id/sessions`, `GET /cohorts/:id/assignments`, `GET /me/progress?cohortId=…` |
| `/app/cohorts/[cohortId]/roadmap` | `GET /cohorts/:id/roadmaps`, `GET /cohorts/:id/sessions`, `GET /cohorts/:id/assignments`, `GET /me/progress` |
| `/app/cohorts/[cohortId]/sessions` | `GET /cohorts/:id/sessions` |
| `/app/sessions/[sessionId]` | `GET /sessions/:id`, `GET /cohorts/:id/assignments`, and `GET /reports` with session scope. |
| `/app/cohorts/[cohortId]/assignments` | `GET /cohorts/:id/assignments`, `GET /me/progress` |
| `/app/assignments/[assignmentId]` | `GET /assignments/:id`, `GET/POST /assignments/:id/submissions` |
| `/app/assignments/[assignmentId]/work/[submissionId]` | `GET/PATCH /submissions/:id`, `POST /submissions/:id/finalize`. Written or project attachments use the shared file flow below. |
| `/app/submissions/[submissionId]` | `GET /submissions/:id`, `GET /submissions/:id/evaluations`, `GET /evaluations/:id`. |
| `/app/cohorts/[cohortId]/progress` | `GET /me/progress`, `GET /me/attendance` with cohort or track scope. |
| `/app/reports` | `GET /reports` |
| `/app/reports/[reportId]` | `GET /reports/:id`, `GET /files/:id/download` for accessible attachments. |
| `/app/members` | `GET /members`, `GET /members/:userId` with member-safe fields. |

Account settings and My applications use the portal shell. Only active leaders can choose the member presentation with `workspace=member`. The server checks identity and ownership on each personal account page. Regular users can open those pages and the restricted overview. Suspended or removed users retain only personal account pages.

The member shell uses the services behind `GET /me` and `GET /me/cohorts` for identity and the cohort switcher. Assignment pages load released revisions and the signed-in student’s attempts. Code execution and PDF upload require the corresponding configured providers.

### Leadership overview, members and admissions

| Frontend page | Backend reads and actions |
| --- | --- |
| `/admin` | Identity, cohorts, a scoped application queue preview and the next published session. |
| `/admin/members` | `GET /members`, `GET /members/:userId` with leader-authorized fields. |
| `/admin/members/[userId]` | `GET /members/:userId`, `PATCH /admin/members/:userId/role`, `PATCH /admin/members/:userId/status` |
| `/admin/members/invites` | `GET/POST /admin/member-invites`, `POST /admin/member-invites/:id/revoke` |
| `/admin/semesters` | `GET/POST /admin/semesters`, `PATCH /admin/semesters/:id` |
| `/admin/cohorts` | `GET/POST /admin/cohorts` |
| `/admin/cohorts/new` | `GET /admin/semesters`, `POST /admin/cohorts` |
| `/admin/cohorts/[cohortId]` | `GET/PATCH /admin/cohorts/:id`, `POST /admin/cohorts/:id/transition` |
| `/admin/cohorts/[cohortId]/enrolments` | `GET/POST /admin/cohorts/:id/enrolments`, `PATCH /admin/cohorts/:id/enrolments/:userId` |
| `/admin/applications?cohort=[id]` | `GET /admin/cohorts/:id/applications` |
| `/admin/applications/[applicationId]` | `GET /admin/applications/:id`, `POST /admin/applications/:id/decision`, `POST /admin/applications/:id/reopen` |
| `/admin/cohorts/[cohortId]/progress` | `GET /admin/cohorts/:id/progress` with track and week filters. |

### Leadership curriculum and sessions

Leaders can open the roadmap library at `/admin/roadmaps` and the cohort-scoped schedule at `/admin/sessions`. Draft curriculum previews stay inside the revision editor. Public roadmaps use their published revision, and cohort learning uses the revision pinned to the cohort.

| Frontend page | Backend reads and actions |
| --- | --- |
| `/admin/roadmaps` | `GET/POST /admin/tracks`, `PATCH /admin/tracks/:id`, `GET/POST /admin/roadmaps` |
| `/admin/roadmaps/new` | `GET /admin/tracks`, `POST /admin/roadmaps` |
| `/admin/roadmaps/[roadmapId]` | `GET /admin/roadmaps/:id`, `POST /admin/roadmaps/:id/draft`, `POST /admin/roadmaps/:id/unpublish` |
| `/admin/roadmaps/[roadmapId]/revisions/[revisionId]` | `GET/PATCH /admin/roadmap-revisions/:id`, `POST /admin/roadmap-revisions/:id/publish` |
| `/admin/cohorts/[cohortId]/roadmaps` | `GET/POST /admin/cohorts/:id/roadmaps` |
| `/admin/sessions?cohort=[id]` | `GET /cohorts/:id/sessions` |
| `/admin/cohorts/[cohortId]/sessions/new` | `GET /admin/cohorts/:id/roadmaps`, `POST /admin/cohorts/:id/sessions` |
| `/admin/sessions/[sessionId]` | `GET /sessions/:id`, `PATCH /admin/sessions/:id` |

### Leadership reports and attendance

Session details link to the attendance roster and the session report. Leaders can edit report drafts, export revisions, and choose a publication audience. Member access follows the current published revision and audience.

| Frontend page | Backend reads and actions |
| --- | --- |
| `/admin/reports` | `GET /reports` with leader access, `POST /admin/reports`, `GET /admin/reports/export`. |
| `/admin/reports/new?session=[id]` | `POST /admin/reports` |
| `/admin/reports/[reportId]` | `GET /reports/:id`, `PATCH /admin/reports/:id`, `GET /admin/reports/:id/revisions`, `POST /admin/reports/:id/draft`, `POST /admin/reports/:id/unpublish`, `POST /admin/reports/:id/archive`, `GET /admin/reports/:id/export`. |
| `/admin/reports/[reportId]/revisions/[revisionId]` | `GET/PATCH /admin/report-revisions/:id`, `POST /admin/report-revisions/:id/publish`. Attachments use the shared file flow. |
| `/admin/attendance?cohort=[id]` | `GET /cohorts/:id/sessions` |
| `/admin/sessions/[sessionId]/attendance` | `GET/PUT /admin/sessions/:id/attendance` |

### Leadership assignments and review

Leaders choose a cohort and a scheduled session to create assignments. Published revisions are read-only, and the separate test-management route is audited. The submission queue shows attempts for the selected assignment.

| Frontend page | Backend reads and actions |
| --- | --- |
| `/admin/assignments?cohort=[id]` | `GET /cohorts/:id/assignments` with leader access. |
| `/admin/sessions/[sessionId]/assignments/new` | `POST /admin/sessions/:id/assignments` |
| `/admin/assignments/[assignmentId]` | `GET /assignments/:id`, `PATCH /admin/assignments/:id`, `GET /admin/assignments/:id/revisions`, `POST /admin/assignments/:id/draft`, `POST /admin/assignments/:id/transition` |
| `/admin/assignments/[assignmentId]/revisions/[revisionId]` | `GET/PATCH /admin/assignment-revisions/:id`, `POST /admin/assignment-revisions/:id/publish` |
| `/admin/assignments/[assignmentId]/revisions/[revisionId]/tests` | `GET/PUT /admin/assignment-revisions/:id/test-cases` |
| `/admin/assignments/[assignmentId]/submissions` | `GET /assignments/:id/submissions` with leader access. |
| `/admin/submissions/[submissionId]` | `GET /submissions/:id`, `POST /admin/submissions/:id/review`. Historical results use `GET /submissions/:id/evaluations` and `GET /evaluations/:id`. |

### Leadership partners, contracts and audit

Partner and contract records are available to leaders. A verified upload adds a contract document revision and retains earlier versions. The audit page supports filters by action, resource and East Africa Time date range.

| Frontend page | Backend reads and actions |
| --- | --- |
| `/admin/partners` | `GET/POST /admin/partners` |
| `/admin/partners/[partnerId]` | `GET/PATCH /admin/partners/:id`, `POST /admin/partners/:id/archive`, `GET/POST /admin/partners/:id/contracts` |
| `/admin/contracts/[contractId]` | `GET/PATCH /admin/contracts/:id`, `GET/POST /admin/contracts/:id/documents`, `POST /admin/contracts/:id/archive`. Contract attachments use the shared file flow with leader access. |
| `/admin/audit` | `GET /admin/audit-events` |

For an attachment, allocate with `POST /files`, upload through the authorized SDK flow at `POST /files/upload`, and check readiness with `GET /files/:id`. Attach ready files using the owning report, submission or contract action. `DELETE /files/:id` applies to eligible draft files, and `GET /files/:id/download` rechecks access before serving content.

## Backend route catalogue

All paths in this catalogue are full URLs relative to the application origin. **Live** marks implemented routes. All other catalogue entries are planned. Access follows the phase specs. **P** means public, **U** verified identity, **M** active member, **C** eligible cohort enrolment, **L** active leader, and **S** authenticated scheduler or provider. Ownership, resource visibility and read-only history still apply.

### Auth.js

| Method | Path | Purpose |
| --- | --- | --- |
| GET/POST | `/api/auth/[...nextauth]` | Auth.js session, sign-in, sign-out and magic-link workflow. **Live** with configured providers. |
| GET | `/api/auth/callback/google` | Google OAuth callback through the Auth.js handler. **Live** |
| GET | `/api/auth/callback/github` | GitHub OAuth callback through the Auth.js handler. **Live** |

### 01 · Foundation

[Phase 01 specification](backend/01-foundation.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/health` | P · **Live** |
| GET | `/api/v1/admin/audit-events` | L · **Live** |
| POST | `/api/v1/internal/jobs/drain` | S · **Live** |

### 02 · Identity and membership

[Phase 02 specification](backend/02-identity-members.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/me` | U · **Live** |
| PATCH | `/api/v1/me` | U · **Live** |
| GET | `/api/v1/members` | M · **Live** |
| GET | `/api/v1/members/:userId` | M · **Live** |
| POST | `/api/v1/admin/member-invites` | L · **Live** |
| GET | `/api/v1/admin/member-invites` | L · **Live** |
| POST | `/api/v1/admin/member-invites/:id/revoke` | L · **Live** |
| POST | `/api/v1/member-invites/accept` | U · **Live** |
| PATCH | `/api/v1/admin/members/:userId/role` | L · **Live** |
| PATCH | `/api/v1/admin/members/:userId/status` | L · **Live** |

### 03 · Admissions and enrolments

[Phase 03 specification](backend/03-admissions.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/public/cohorts` | P · **Live** |
| GET | `/api/v1/public/cohorts/:slug` | P · **Live** |
| GET/POST | `/api/v1/admin/semesters` | L · **Live** |
| PATCH | `/api/v1/admin/semesters/:id` | L · **Live** |
| GET/POST | `/api/v1/admin/cohorts` | L · **Live** |
| GET/PATCH | `/api/v1/admin/cohorts/:id` | L · **Live** |
| POST | `/api/v1/admin/cohorts/:id/transition` | L · **Live** |
| POST | `/api/v1/cohorts/:cohortId/applications` | U · **Live** |
| GET | `/api/v1/me/applications` | U · **Live** |
| GET/PATCH | `/api/v1/me/applications/:id` | U-own · **Live** |
| POST | `/api/v1/me/applications/:id/withdraw` | U-own · **Live** |
| GET | `/api/v1/admin/cohorts/:id/applications` | L · **Live** |
| GET | `/api/v1/admin/applications/:id` | L · **Live** |
| POST | `/api/v1/admin/applications/:id/decision` | L · **Live** |
| POST | `/api/v1/admin/applications/:id/reopen` | L · **Live** |
| GET | `/api/v1/me/cohorts` | M · **Live** |
| GET/POST | `/api/v1/admin/cohorts/:id/enrolments` | L · **Live** |
| PATCH | `/api/v1/admin/cohorts/:id/enrolments/:userId` | L · **Live** |

### 04 · Roadmaps and sessions

[Phase 04 specification](backend/04-roadmaps-sessions.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/public/roadmaps` | P · **Live** |
| GET | `/api/v1/public/roadmaps/:slug` | P · **Live** |
| GET/POST | `/api/v1/admin/tracks` | L · **Live** |
| PATCH | `/api/v1/admin/tracks/:id` | L · **Live** |
| GET/POST | `/api/v1/admin/roadmaps` | L · **Live** |
| GET | `/api/v1/admin/roadmaps/:id` | L · **Live** |
| POST | `/api/v1/admin/roadmaps/:id/draft` | L · **Live** |
| GET/PATCH | `/api/v1/admin/roadmap-revisions/:id` | L · **Live** |
| POST | `/api/v1/admin/roadmap-revisions/:id/publish` | L · **Live** |
| POST | `/api/v1/admin/roadmaps/:id/unpublish` | L · **Live** |
| GET/POST | `/api/v1/admin/cohorts/:id/roadmaps` | L · **Live** |
| GET | `/api/v1/cohorts/:id/roadmaps` | C/L · **Live** |
| GET | `/api/v1/cohorts/:id/sessions` | C/L · **Live** |
| GET | `/api/v1/sessions/:id` | C/L · **Live** |
| POST | `/api/v1/admin/cohorts/:id/sessions` | L · **Live** |
| PATCH | `/api/v1/admin/sessions/:id` | L · **Live** |

### 05 · Files, reports and attendance

[Phase 05 specification](backend/05-reports-files.md)

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/files` | C-active/L as applicable · **Live** |
| POST | `/api/v1/files/upload` | authenticated SDK flow · **Live** |
| GET | `/api/v1/files/:id` | resource policy · **Live** |
| GET | `/api/v1/files/:id/download` | resource policy; contract PDFs require L · **Live** |
| DELETE | `/api/v1/files/:id` | owning permitted draft actor/L · **Live** |
| GET | `/api/v1/reports` | M/L · **Live** |
| GET | `/api/v1/reports/:id` | M/L · **Live** |
| POST | `/api/v1/admin/reports` | L · **Live** |
| PATCH | `/api/v1/admin/reports/:id` | L · **Live** |
| GET | `/api/v1/admin/reports/:id/revisions` | L · **Live** |
| GET/PATCH | `/api/v1/admin/report-revisions/:id` | L · **Live** |
| POST | `/api/v1/admin/reports/:id/draft` | L · **Live** |
| POST | `/api/v1/admin/report-revisions/:id/publish` | L · **Live** |
| POST | `/api/v1/admin/reports/:id/unpublish` | L · **Live** |
| POST | `/api/v1/admin/reports/:id/archive` | L · **Live** |
| GET | `/api/v1/admin/reports/:id/export` | L · **Live** |
| GET | `/api/v1/admin/reports/export` | L · **Live** |
| GET | `/api/v1/admin/sessions/:id/attendance` | L · **Live** |
| PUT | `/api/v1/admin/sessions/:id/attendance` | L · **Live** |
| GET | `/api/v1/me/attendance` | M · **Live** |

### 06 · Assignments and submissions

[Phase 06 specification](backend/06-assignments.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/cohorts/:id/assignments` | C/L · **Live** |
| GET | `/api/v1/assignments/:id` | C/L · **Live** |
| POST | `/api/v1/admin/sessions/:id/assignments` | L · **Live** |
| PATCH | `/api/v1/admin/assignments/:id` | L · **Live** |
| GET | `/api/v1/admin/assignments/:id/revisions` | L · **Live** |
| GET/PATCH | `/api/v1/admin/assignment-revisions/:id` | L · **Live** |
| POST | `/api/v1/admin/assignments/:id/draft` | L · **Live** |
| POST | `/api/v1/admin/assignment-revisions/:id/publish` | L · **Live** |
| POST | `/api/v1/admin/assignments/:id/transition` | L · **Live** |
| POST | `/api/v1/assignments/:id/submissions` | C-active (own) · **Live** |
| GET | `/api/v1/assignments/:id/submissions` | C-own/L · **Live** |
| GET/PATCH | `/api/v1/submissions/:id` | C-own/L read; C-active-own write · **Live** |
| POST | `/api/v1/submissions/:id/finalize` | C-active-own · **Live** |
| POST | `/api/v1/admin/submissions/:id/review` | L · **Live** |
| GET | `/api/v1/me/progress` | M · **Live** |
| GET | `/api/v1/admin/cohorts/:id/progress` | L · **Live** |

### 07 · Optional test cases and previous evaluation results

[Phase 07 specification](backend/07-evaluation.md)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/v1/admin/assignment-revisions/:id/test-cases` | L · **Live** |
| PUT | `/api/v1/admin/assignment-revisions/:id/test-cases` | L · **Live** |
| POST | `/api/v1/submissions/:id/runs` | C-active-own · **Disabled · 503** |
| GET | `/api/v1/evaluations/:id` | C-own/L · **Live** |
| POST | `/api/v1/evaluations/:id/refresh` | C-active-own/L · **Disabled · 503** |
| GET | `/api/v1/submissions/:id/evaluations` | C-own/L · **Live** |
| POST | `/api/v1/admin/submissions/:id/retry-evaluation` | L · **Disabled · 503** |

Code submission goes directly to manual leader review. Automated evaluation jobs are disabled.

### 08 · Partners and contracts

[Phase 08 specification](backend/08-partners-contracts.md)

| Method | Path | Access |
| --- | --- | --- |
| GET/POST | `/api/v1/admin/partners` | L · **Live** |
| GET/PATCH | `/api/v1/admin/partners/:id` | L · **Live** |
| POST | `/api/v1/admin/partners/:id/archive` | L · **Live** |
| GET/POST | `/api/v1/admin/partners/:id/contracts` | L · **Live** |
| GET/PATCH | `/api/v1/admin/contracts/:id` | L · **Live** |
| GET/POST | `/api/v1/admin/contracts/:id/documents` | L · **Live** |
| POST | `/api/v1/admin/contracts/:id/archive` | L · **Live** |

Contract downloads use the shared file download route from Phase 05 with the leader check.

## Contract details to resolve before wiring

- The registration page opens a public cohort by slug, but submission uses a cohort ID. Confirm the public cohort detail DTO supplies the stable ID needed for the submit action.
- The administrator overview composes existing scoped endpoints. Add a dedicated dashboard aggregate only if a later backend contract specifies one.
- Optional editorial pages and navigation entries require approved copy and a defined route. The frontend specs describe these as optional sections, so this catalogue covers the explicit page inventory.
