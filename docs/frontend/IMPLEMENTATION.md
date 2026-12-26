# ClubIQ frontend implementation handoff

The route catalogue and backend services define the current contracts. This log records frontend coverage and release checks.

| Phase | Status | Commit/PR | Routes implemented | Test results / blockers |
|---|---|---|---|---|
| F01 Design system | Cleared to proceed | `neil/overhaul/base` | Shared theme, controls and development-only `/design-system` | 19 Chromium checks passed. [Review images](ui-screenshots/phase-01/) |
| F02 Shell/routing | Visual review pending | `neil/overhaul/base` | Public, account, member and leader layouts | [Local role preview](LOCAL-DEMO.md), [workspace review](ui-screenshots/workspace/) and [earlier shell review](ui-screenshots/phase-02/) |
| F03 Public/admissions | Implemented locally | `neil/overhaul/base` | Public catalogues, `/register/[slug]`, `/sign-in`, `/auth/*`, `/invite/accept`, `/account/*`, `/privacy` | Local acceptance passed. Hosted provider checks and approved privacy notice pending |
| F04 Member learning | Implemented locally | `neil/overhaul/base` | `/app`, cohort roadmap/sessions/assignments/progress, session details, report library and directory | Local Chromium, accessibility and access checks passed |
| F05 Code workspace | Implemented locally | neil/overhaul/base | Assignment details, draft editor, submitted code and Evaluation | Manual review and immutable attempt history tested. Live uploads and scanning pending |
| F06 Admin members/cohorts | Implemented locally | `neil/overhaul/base` | `/admin`, members and invitations, semesters, cohorts, enrolments, progress and application review | Local Chromium and recent-auth integration checks passed. Hosted invitation and email verification delivery pending |
| F07 Admin curriculum | Implemented locally | `neil/overhaul/base` | Track and roadmap library, revision builder, cohort pins, and session scheduling | Local browser coverage for draft edits, publication and pinned history |
| F08 Admin reports/attendance | Implemented locally | `neil/overhaul/base` | Leadership report library, editor, revision history, exports, attendance index and session rosters | Local Chromium coverage for publication, audience, export limits and atomic attendance updates. Hosted image transfer and scanning pending |
| F09 Admin assignments/review | Implemented locally | neil/overhaul/base | Assignment library, revisions, test editor, review queue and progress | Tested manual grading, line comments, extra notes, attribution and corrections |
| F10 Partners/audit | Implemented locally | `neil/overhaul/base` | Partner registry and details, contracts and private document history, audit events | Browser coverage for duplicates, document readiness and versioning, archive, recent authentication, audit and access revocation. Hosted file transfer and retrieval pending |
| F11 Integration/QA | Local automated checks passed. Release blocked | `neil/overhaul/base` | Public, applicant, member and leader journeys on standalone production builds | 10 Chromium, 13 HTTP, 45 PostgreSQL integration, 17 unit. [Acceptance results and open checks](FRONTEND-AUDIT.md) |

## Latest handoff

### Portal settings and restricted member access · ready for review

In [Demo mode](LOCAL-DEMO.md), choose **Regular** to review the Friday Studio prompt and personal account links. Try a private member URL such as `/app/members` and verify that the overview remains restricted. Switch to **Member** and **Leader** to review **Account settings** in each workspace. The account menu still offers Sign out, and personal application history stays separate from leadership review.

All seven Chromium demo tests passed against the Docker preview. The registration and approval browser test and all 49 integration tests passed against an isolated PostgreSQL 17 database. Desktop and mobile checks covered the restricted overview and account settings for all three roles.

### Workspace navigation and overviews · awaiting visual review

Open [the local preview](http://localhost:3100/) and turn on **Demo mode** to start as a member. Choose **Leader** for administration or **Regular** for the applicant experience. The following screenshots use fictional records on an isolated production build. Dates, assignments and the review queue can differ in the local preview.

| View | Desktop | Phone | Narrow phone |
|---|---|---|---|
| Member overview | [1440px](ui-screenshots/workspace/member-desktop.png) | [390px](ui-screenshots/workspace/member-mobile.png) | [320px](ui-screenshots/workspace/member-small.png) |
| Leadership overview | [1440px](ui-screenshots/workspace/leader-desktop.png) | [390px](ui-screenshots/workspace/leader-mobile.png) | [320px](ui-screenshots/workspace/leader-small.png) |
| Resume a draft | [1440px](ui-screenshots/workspace/member-draft.png) | [390px](ui-screenshots/workspace/member-draft-mobile.png) | |

The full-width header keeps cohort selection, page search and account controls together. Try the [compact sidebar](ui-screenshots/workspace/sidebar-compact.png), [mobile menu](ui-screenshots/workspace/leader-menu.png) and [page finder](ui-screenshots/workspace/finder.png). Ctrl+K or ⌘K searches the available navigation links. The editor keeps its shortcuts and warns before abandoning unsaved work.

The member overview prioritizes the next published session, then a draft or unstarted work. Deadlines use EAT. Ties favour drafts and unstarted assignments. Work without a deadline follows dated work. A new draft after submission preserves the track's submitted count. Check [completed history](ui-screenshots/workspace/member-history.png) and [no enrolment](ui-screenshots/workspace/member-unenrolled.png). Leadership shows registration, active enrolment, up to five pending applications, session details and scoped review links. The layout adapts to an [empty queue](ui-screenshots/workspace/leader-empty-queue.png).

The production build, lint, type checking, 23 unit tests, 45 database integration tests and 14 API tests passed. Chromium passed 19 production checks on the isolated database, 11 on the imported programme including the four that needed Spring data, and 25 development checks. Both overviews and their navigation were exercised in Chromium, Firefox and WebKit. Checks covered 36 linked destinations at six widths, keyboard focus, unsaved changes, enlarged text and automated accessibility scans.

The [local production build](http://localhost:3000/) excludes the demo switch and endpoint. Google, GitHub and email providers were present. Live OAuth and email delivery remain unverified. Visual approval is pending.

### Public redesign · Batch 04 · awaiting visual review

| Page | Desktop | Mobile |
|---|---|---|
| [Community](http://localhost:3000/community) | [1440px](ui-screenshots/batch-04/community-desktop.png) | [390px](ui-screenshots/batch-04/community-mobile.png) |
| [Partners](http://localhost:3000/partners) | [1440px](ui-screenshots/batch-04/partners-desktop.png) | [390px](ui-screenshots/batch-04/partners-mobile.png) |
| Mentoring proposal | [1440px](ui-screenshots/batch-04/partners-desktop-proposal.png) | [390px](ui-screenshots/batch-04/partners-mobile-proposal.png) |

The [Community reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=community) informed the workshop feature, milestone rows and project graphics. Community covers 2026 accomplishments, three accelerator selections and historical industry experiences. Home and Community share the same project summaries.

The [Partners reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=partners) informed the lime feature, contribution cards and planning section. The approved public contact channel is still pending. Visitors can edit and copy a draft locally. Closing the dialog discards the text. No inquiry is submitted and the private partner registry remains separate.

The production build, type checking, lint and 14 HTTP tests passed. Chromium passed 19 checks on the isolated database and 11 on the imported Spring programme, including the four skipped on the empty database. Both pages fit widths from 320px to 1440px. Automated accessibility scans of both pages and the proposal dialog reported no violations. All five templates passed copy, focus return and reset checks.

### Public redesign · Batch 03 · cleared to proceed

| Page | Desktop | Mobile | Detail views |
|---|---|---|---|
| [Sessions](http://localhost:3000/sessions) | [1440px](ui-screenshots/batch-03/sessions-desktop.png) | [390px](ui-screenshots/batch-03/sessions-mobile.png) | [Desktop](ui-screenshots/batch-03/sessions-desktop-detail.png) · [Mobile](ui-screenshots/batch-03/sessions-mobile-detail.png) |
| [Resources](http://localhost:3000/resources) | [1440px](ui-screenshots/batch-03/resources-desktop.png) | [390px](ui-screenshots/batch-03/resources-mobile.png) | [Desktop](ui-screenshots/batch-03/resources-desktop-detail.png) · [Mobile](ui-screenshots/batch-03/resources-mobile-detail.png) |

The [Sessions reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=sessions) and [Resources reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=resources) informed the filters, typography, spacing, cards and reading dialogs. Sessions shows four upcoming slots and a monthly schedule covering the 22 published Spring dates. Only the Friday Studio cohort accepts registrations. Resources offers two roadmap links and seven online exercises based on the published curriculum. An exercise disappears if its matching week title changes or the roadmap becomes unavailable. No internal files are served.

The local production build, lint, type checking and 14 HTTP tests passed. Chromium passed 15 checks on the isolated database and seven programme checks on the local Spring import, including the four checks skipped on the empty database. The two pages fit widths from 320px to 1440px. Accessibility scans of the pages and selected dialogs reported no violations. All 26 session triggers and seven guide triggers opened their dialogs, and their roadmap links resolved.

### Public redesign · Batch 02 · cleared to proceed

| Page | Desktop | Mobile |
|---|---|---|
| [Programs](http://localhost:3000/programs) | [1440px](ui-screenshots/batch-02/programs-desktop.png) | [390px](ui-screenshots/batch-02/programs-mobile.png) |
| [Friday Studio](http://localhost:3000/roadmaps) | [1440px](ui-screenshots/batch-02/friday-desktop.png) | [390px](ui-screenshots/batch-02/friday-mobile.png) |
| [LeetCode and DSA](http://localhost:3000/roadmaps/wednesday-leetcode-dsa) | [1440px](ui-screenshots/batch-02/wednesday-desktop.png) | [390px](ui-screenshots/batch-02/wednesday-mobile.png) |

The [Programs reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=program) and [Roadmaps reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=roadmap) informed the typography, spacing, assessment breakdowns and weekly rows. Programs uses the December Studio proposal and the DSA guide. Friday cohort registration depends on the published intake and privacy notice. Wednesday requires no registration.

The roadmap index opens Friday Studio when published. Both tracks support keyboard navigation, milestones and shareable week links. Inspect the [week eight assessment](ui-screenshots/batch-02/technical-review.png) and [mobile discovery filter](ui-screenshots/batch-02/phase-mobile.png). Session and resource destinations retain the published timetable and weekly guides until the next batch.

Production build, lint, type checking and 14 HTTP tests passed. In Chromium, 13 tests passed on the isolated test database. The two tests requiring the Spring import ran separately against the local programme and passed, covering all 22 published weeks. The desktop and mobile accessibility scans for Programs and both curricula reported no violations. Chromium checks covered widths from 320px to 1440px.

### Public redesign · Batch 01 · cleared to proceed

Inspect [Home on desktop](ui-screenshots/batch-01/desktop.png), [Home on mobile](ui-screenshots/batch-01/mobile.png) and the [mobile menu](ui-screenshots/batch-01/mobile-menu.png). These captures use the local production build with the imported Spring 2027 semester. [Desktop](ui-screenshots/batch-01/open-desktop.png) and [mobile](ui-screenshots/batch-01/open-mobile.png) open-registration examples use a temporary Friday Studio fixture on an isolated database. Registration remains closed on the review site.

- The [Home reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=home) informed the typography, arch crop, date note, outcome strip, track panels, cohort callout and footer. The initials are typeset for review. The workshop and peer review images are the existing captioned illustrations.
- The header uses Home, Programs, Roadmaps, Sessions, Resources, Community and Partners. Programs, Community and Partners point to Home sections. Sessions links to the published timetable, with the weekly schedules on Home as a fallback. Resources links to the existing guides on Roadmaps. The remaining public redesign batches are pending review.
- The [local sign-in screen](ui-screenshots/batch-01/sign-in.png) shows email, Google and GitHub when the app is started with the provider settings in `.env.local`. The [provider list](http://localhost:3000/api/auth/providers) confirmed all three. Live delivery and OAuth round trips remain untested.
- Checked 320–1440px, menu keyboard access, link destinations, Friday-only registration visibility and both schedules. The production build, lint, type checks, 12 production browser tests, 14 HTTP tests and 22 development browser tests passed. Automated accessibility scans reported no violations on Home at 390px and 1440px.

### Phase 02 shell and routing review

The [Home reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=home) informed the header, compact mobile menu and grouped forest footer. The shell uses a text wordmark pending an approved mark. [Start the local demo](LOCAL-DEMO.md) to inspect the role switcher. The open-registration examples use a temporary Friday Studio fixture in an isolated production build. All private screen examples use fictional accounts.

| View | Desktop | Mobile |
|---|---|---|
| Public | [Header](ui-screenshots/phase-02/public-desktop.png) | [Header](ui-screenshots/phase-02/public-mobile.png) · [Menu](ui-screenshots/phase-02/public-menu-mobile.png) |
| Friday registration open | [Header](ui-screenshots/phase-02/registration-open-desktop.png) | [Menu](ui-screenshots/phase-02/registration-open-mobile.png) |
| Footer | [Desktop](ui-screenshots/phase-02/footer-desktop.png) | [Mobile](ui-screenshots/phase-02/footer-mobile.png) |
| Regular | [Applications](ui-screenshots/phase-02/regular-desktop.png) | [Applications](ui-screenshots/phase-02/regular-mobile.png) |
| Member | [Overview](ui-screenshots/phase-02/member-desktop.png) | [Overview](ui-screenshots/phase-02/member-mobile.png) · [Menu](ui-screenshots/phase-02/member-menu-mobile.png) · [Cohorts](ui-screenshots/phase-02/member-switcher-mobile.png) |
| Leader | [Overview](ui-screenshots/phase-02/leader-desktop.png) | [Overview](ui-screenshots/phase-02/leader-mobile.png) · [Menu](ui-screenshots/phase-02/leader-menu-mobile.png) |

- Programs, Sessions, Resources, Community and Partners link to implemented sections until dedicated pages are reviewed. Join cohort checks the configured Spring 2027 intake and privacy notice. The existing cohort catalogue and direct admission flow are unchanged and require the Friday-only review in F03.
- Local checks passed for production build, lint, type checking, 22 development and 11 production Chromium tests, 14 HTTP tests, 45 database integration tests and 17 unit tests. Production returned 404 for the demo session route. Live provider sign-in remains a separate end-to-end check.
- Stop here for human review before F03.

### Phase 01 design review

- The [Home reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/?page=home) informed the display type, spacing, pill actions and image treatment. Public pages use Space Grotesk throughout. Workspace controls retain Inter. The gallery reuses the existing workshop illustration and keeps its examples local.
- Inspect [desktop](ui-screenshots/phase-01/desktop.png) and [mobile](ui-screenshots/phase-01/mobile.png), including [form validation](ui-screenshots/phase-01/mobile-validation.png) and the [confirmation dialog](ui-screenshots/phase-01/desktop-dialog.png). Keyboard, focus, reduced motion, accessibility scans and 200% browser zoom were checked. The standalone build returns 404 for the gallery.
- The user cleared the move to Phase 02. The gallery is independent of the local role switcher. Registration applies only to the Friday Studio cohort. Wednesday LeetCode and DSA sessions require no registration.

### Previous implementation

- Spring 2027 programme content is in the existing local ClubIQ database. Both curricula are imported and pinned, the public landing page features the documented 2026 outcomes, and the Spring intake page reads the published session timetable. [Import, verification and screenshots](PROGRAMME-IMPLEMENTATION.md)
- The local Compose stack has ordinary session credentials for a verified regular account, member and leader. The browser recheck used each role separately and fixed loss of cohort scope in leadership navigation and the public Cohorts indicator on registration pages. [Local test accounts](LOCAL-DEMO.md), [acceptance evidence](FRONTEND-AUDIT.md)
- The frontend recheck verified 63 route and role combinations at four widths and 200% zoom. The public flow now exposes paused registration before sign-in if the approved privacy notice is missing. Published roadmap detail pages offer a track switcher. Private history and denied API actions rerun the workspace guards. Cohort assignment and enrolment filters retain their scope through navigation. [Evidence and release blockers](FRONTEND-AUDIT.md)
- F01a–F01c. The root layout loads shared tokens, semantic component styles and self-hosted Space Grotesk and Inter. The variable font packages use the SIL Open Font License 1.1. [Space Grotesk](https://fontsource.org/fonts/space-grotesk/about) and [Inter](https://fontsource.org/fonts/inter/about)
- Components in `src/components/ui` cover actions, labeled fields, sorting and cursor controls, navigation, feedback, files and progress. Radix handles accordion, tabs, menus and dialog focus. File selection validates type and size locally. The assignment workspace displays upload progress and reads verification and readiness from the upload service.
- Tailwind CSS v4 uses the Turbopack loader recommended by the installed Next.js release. Tailwind utilities use the existing colour and layout tokens. Shared component styles and the project’s global reset remain in use.
- The public pages read published data through the shared server services. Roadmap details support expandable weeks, direct week links and public resources. Cohorts display registration windows in East Africa Time and support filtering to open registration. Catalogue errors and empty states have distinct messages.
- Registration requires a verified personal email, an open cohort, and acknowledgment of an approved notice. Configure `PRIVACY_NOTICE_TEXT` and `PRIVACY_NOTICE_VERSION` together. Applicants can track, edit, or withdraw their own applications. Approved applicants with eligible enrolments can open the protected cohort landing.
- Four Chromium checks passed against the standalone app. They cover published catalogues, mobile navigation, axe, closed registration, consent, application edits and withdrawal, leader decisions, cross-account access, expired invitations, profile edits, and sign-out. Sign-in providers were exercised with mocked responses in the backend suite. Hosted OAuth and email-link delivery still need verification.
- The Tailwind member workspace uses eligible cohort IDs in the URL and the pinned roadmap revision for each track. It reads scheduled sessions, released assignments, own progress and attendance, published reports, and the minimal directory fields through authorized services. The member browser check covers 360px navigation, axe, completion, withdrawal, private deep links and directory privacy.
- F05 uses Monaco or a plain textarea, server drafts and idempotent submission. Students see their original source with a signed evaluation underneath. [Student screenshot](ui-screenshots/manual-review/member-mobile.png)
- F06 lets leaders manage club membership and invitations, publish cohorts, manage registration and enrolments, and review applications. The leadership browser check covers mobile accessibility, revocation, publication, capacity and stale-decision conflicts, and reviewer-note privacy. The backend integration verifies that a new email link authorizes a sensitive membership change and returns to the same member record.
- F07 lets leaders edit and reorder weeks and session templates, preview drafts, publish or unpublish revisions, and pin a published revision to a cohort. Scheduling uses explicit East Africa Time inputs and supports extra sessions, rescheduling, completion, and cancellation. The curriculum browser check exercises 360px editing, keyboard ordering, stale versions, and access to pinned curriculum after later publication or unpublishing.
- F08 uses Tiptap for structured report drafts and the member reader for previews. The editor saves versioned changes, inserts verified private images, and keeps published revisions read-only. Leaders can export individual revisions or scoped published collections in PDF and Markdown. The mobile attendance roster saves only changed rows in one request. The browser test verifies conflict rollback, report audience changes and export limits. [Tiptap Next.js guide](https://tiptap.dev/docs/editor/getting-started/install/nextjs)

- F09 keeps submitted code read-only. Leaders publish scores with line comments or extra notes. The server records the reviewer and time, retains previous versions and keeps correction reasons private. Automated practice and grading are disabled. [Leader screenshot](ui-screenshots/manual-review/leader-desktop.png)
- F10 surfaces duplicate warnings from the registry API. The contract document workflow waits for scanning and adds a new revision for each PDF. Downloads recheck live access, including for archived contracts. The audit page shows the backend’s allowlisted metadata.
- F11 used disposable PostgreSQL fixtures for public, applicant, member and leader journeys. Browser checks used the actual application endpoints for writes, report exports and access checks. Provider-dependent states used test fixtures and mocked transports in the backend integration suite. Responsive checks covered 320, 360, 390, 768, 1024 and 1440px. Axe ran on selected public, member and leadership screens.
- The Turbopack rule uses DOMPurify 3.5.2 in Monaco’s browser bundle. Remove it after a Monaco release ships a patched sanitizer and the bundle and audit pass verification. [DOMPurify release](https://github.com/cure53/DOMPurify/releases/tag/3.5.2) and [Monaco bundled dependency report](https://github.com/microsoft/monaco-editor/issues/5517)

## Release checks

Run `npm run lint`, `npm run typecheck`, `npm run db:check`, `npm run db:generate`, `npm test` and `npm audit --omit=dev`. The production build runs with `docker compose -f compose.overhaul.yaml up --build --wait`. Run the PostgreSQL integration, HTTP and Playwright suites using the local test environment. [Local test commands](../backend/LOCAL.md#run-the-checks)

Before launch, approve the public identity and privacy copy. Run staging smoke tests for OAuth and email delivery, private Blob uploads and downloads, scanning, manual evaluation and correction, and authenticated job dispatch. Measure cold and warm latency from Nairobi and verify production caching and backups. [Hosted release checklist](../backend/HANDOFF.md#hosted-release-work)
