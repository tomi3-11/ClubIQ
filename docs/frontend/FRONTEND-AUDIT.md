# ClubIQ frontend acceptance audit

**Release decision — NOT READY.** The local demo registration journey uses a fictional notice. The live configuration still needs approved notice text and version. Google and GitHub accepted the authorization requests with the expected localhost callbacks. Completing either sign-in requires an eligible provider test account. Email delivery remains deferred pending a verified sender domain. Live uploads, scanning and code evaluation remain open.

**Scope.** Frontend F01–F11 on the local working copy of `neil/overhaul/base`, based on `13fb44e`. The former Compose demo supplied independent browser sessions for a verified account without membership, an active member and an active leader. The existing app on `localhost:3000` supplied the actual provider entry points and now also hosts the local test accounts. Disposable test databases supplied completed, withdrawn, suspended, removed, rejected and approved states and isolated records for membership, grading and contract mutations. Identity, evaluation and storage integration tests used controlled transports where applicable. [Local test accounts](LOCAL-DEMO.md)

The persistent-browser pass covered 73 route and role combinations, 365 layout checks at 360, 768, 1024 and 1440px and native Chromium 200% zoom, 73 axe scans, and 148 same-origin link destinations. The earlier long-content recheck covered 63 route and role combinations with unbroken titles, names, links and code. The homepage uses the two approved illustrations. [Maker Studio reference](https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/)

After consolidation, Chromium verified the Spring 2027 link, its two published roadmaps, the 12-row timetable and the closed registration notice on `localhost:3000`. Each seeded account resolved to its expected workspace in a separate browser context, and the member and leader views showed the copied learning and admissions data. [Regular account](../../test-results/consolidated/regular.png) · [Member workspace](../../test-results/consolidated/member.png) · [Leader workspace](../../test-results/consolidated/leader.png)

**Results.** 49 pass, 1 fail, 12 blocked, 0 not applicable. Blocked results require live identity, email, evaluator or file services.

## Public UI and identity

| Check | Priority | Result | Route, role and viewport | Observation and retest |
| --- | --- | --- | --- | --- |
| V01 | P2 | PASS | Public and workspace pages, representative desktop/mobile | Checked shared canvas, forest, sage and lime tokens. Lime actions use dark text. |
| V02 | P2 | PASS | Home, sign-in, member and leader headers, 360–1440px | Reduced the hero to the shared 40–80px range. Workspace desktop headings use the shared 30–36px range. The hero uses a single serif emphasis. |
| V03 | P2 | PASS | Home, member overview, leader overview | Inspected the editorial hero, compact workspace headers, sidebar and panels. |
| V04 | P2 | PASS | Home and representative private pages | Used the two authorized reference illustrations with captions. Public counts, offers and dates come from publication data where present. |
| V05 | P1 | PASS | Registration, approval and archive dialogs, 360/desktop | Checked labelled statuses, distinct action styles, keyboard focus and confirmations. |
| V06 | P1 | PASS | Public, applicant, member and leader surfaces at 360–1440px and 200% | Checked shared inputs, controls, cards, tables, tabs, statuses and errors. Long headings, links and names wrap within the layout. Axe reported no WCAG A/AA violations on the 73 rendered demo surfaces. |
| N01 | P2 | FAIL | Public header, 1440px | Brand text and navigation align correctly. Cohorts now stays marked current on the registration route. The implementation still uses a text wordmark in place of the requested App Factory mark, which needs an approved asset. |
| N02 | P1 | PASS | Home, anonymous, applicant, member and leader | Observed Sign in, My applications and the authorized workspace destinations. With an in-window cohort and no notice, the home and header remove application CTAs. The catalogue and registration page show Applications paused. |
| N03 | P1 | PASS | Home, roadmaps and cohorts, guest | Followed live and fixture links, reloaded a roadmap deep link and used Back/Forward. |
| N04 | P1 | PASS | Public menu, guest, 360px | Enter opens the disclosure. Escape closes it and restores focus. Following a link closes it. |
| N05 | P2 | PASS | Public pages, guest | Forest footer links resolve to Roadmaps, Cohorts and Privacy. |
| A01 | P1 | PASS | Sign-in, guest, 360 and 1440px | The local provider endpoint and sign-in form show Resend, Google and GitHub. |
| A02 | P0 | BLOCKED | Sign-in, guest, configured local providers | Earlier live send returned 503 after Resend returned 403 for the unverified sender domain. Email delivery was skipped in this pass. Receipt, callback, reuse and approval mail require a verified sender. |
| A03 | P0 | BLOCKED | Sign-in, guest, configured local providers | Clicked both real provider buttons and verified HTTP 302 from each authorization endpoint and the expected localhost callback. Account consent and the completed callback require eligible provider accounts. Local transport tests verify email checks and account linking. |
| A04 | P0 | PASS | Registration and invite, guest/applicant | The registration gate preserves its slug, invite state preserves the permitted route, and auth integration tests enforce safe returns. |
| A05 | P1 | PASS | Account/app, applicant and members | Checked the applicant redirect and the member and leader destinations. The account menu signs out to the public home. |
| A06 | P0 | PASS | Application detail, applicant, 360px | Checked pending, withdrawn, rejected and approved views. Approved opens the authorized cohort. Private reviewer notes stay hidden. |
| A07 | P0 | BLOCKED | Profile and membership verification | Profile edits and read-only email passed. The recent-verification UI and backend integration passed with fixtures, while real email verification is blocked by A02. |

## Public registration and member workspace

| Check | Priority | Result | Route, role and viewport | Observation and retest |
| --- | --- | --- | --- | --- |
| P01 | P1 | PASS | Home, guest, 360–1440px | Reviewed both photos, two-track overview, joining steps and hero links. Applied routes use currently open cohorts. |
| P02 | P1 | PASS | Public roadmap and detail, guest, 360–1440px and 200% | Verified published track links, ordered weeks, week jump and expanded objectives. The detail page now switches between published roadmaps using keyboard-accessible links and a current-page label. The browser test follows the second track and returns to the expanded week with Back. |
| P03 | P0 | PASS | Public and pinned roadmaps, guest/member | Published a newer revision, kept the cohort pinned and confirmed a draft or unpublished slug returned 404. |
| P04 | P1 | PASS | Cohorts and register, guest | Verified open/closed cards and scopes. The public share link opens the correct cohort. |
| P05 | P0 | PASS | Demo registration and Privacy, guest and verified account, 360px and desktop | Verified the read-only email, required labels and controls, empty consent, keyboard operation, consent link and fixture version. The existing app showed the paused state with the privacy settings unset. Release still requires the approved production notice text and version. |
| P06 | P0 | PASS | Application detail, applicant/leader, 360px | Submitted, edited, withdrew, reopened, rejected and approved fixture applications. Version, duplicate and capacity checks run in the integration suite. |
| M01 | P1 | PASS | Learning workspace, member, 360, 1024 and desktop | Checked the compact title area, 248px sidebar, drawer and selected links. |
| M02 | P0 | PASS | Member home and cohort access | Checked active, completed, withdrawn and no-cohort states. The directory and report links remain available to an active member. |
| M03 | P0 | PASS | Member home and cohort roadmaps, 1024px | Switched a fixture user between two eligible cohorts and verified that another cohort's member received 404 on a private deep link. |
| M04 | P1 | PASS | Mobile member account menu | Opened Account by keyboard, followed Profile and signed out through the menu. |
| L01 | P1 | PASS | Member overview, desktop/mobile | Observed the next scheduled session, upcoming assignment and empty no-cohort state. |
| L02 | P1 | PASS | Member roadmap, desktop/mobile | Checked pinned revision, actual objectives, links and hidden session exclusion. |
| L03 | P1 | PASS | Session list/detail, member, mobile | Used the schedule filter and followed a completed session to its report. Inspected date, track, week and status filtering against the service. |
| L04 | P1 | PASS | Assignment list/detail, member | Checked released assignments, attempt status, deadlines, exhausted attempts and completed-enrolment history. |
| L05 | P1 | PASS | Assignment details and attempt routes, member | Checked instructions, deliverables, rubric, draft, immutable attempt and peer denial. |
| L06 | P1 | BLOCKED | Code workspace, member, desktop/mobile | Monaco, textarea and compact tabs render. Live practice and graded evaluation require the configured Judge0-compatible service. |
| L07 | P0 | BLOCKED | Code draft and results, member | Draft persistence, stale versions, polling and retry contract passed with test data. Live execution and final scoring remain unverified. |
| L08 | P0 | BLOCKED | Report/project work, member | Text and repository submission passed. Fixture states exercised PDF readiness. Live private upload, scan and download require the configured providers. |
| L09 | P0 | PASS | Progress and attendance, member | Verified actual submission counts and scores, an explicit unrecorded status and the private attendance projection. |
| L10 | P0 | BLOCKED | Reports and directory, member | Verified report visibility, draft protection and minimal directory fields. Live image transfer and delivery require the configured private storage and scanner. |

## Leader workspace and interaction checks

| Check | Priority | Result | Route, role and viewport | Observation and retest |
| --- | --- | --- | --- | --- |
| D01 | P1 | PASS | Leadership shell, 360 and desktop | Selected Next Studio Intake, then followed Sessions, Assignments, Reports, Attendance and Applications. The sidebar now preserves that cohort in the URL and selected filters. Inspected labelled groups, selected links, breadcrumbs and mobile drawer. |
| D02 | P1 | PASS | Leadership applications, sessions, assignments, attendance, enrolments and progress, 1024px | Verified real page boundaries and retained filters with 23 matching records in the four primary queues, then checked 24 enrolments across two pages and a separately paginated eligible-member search. Changing the assignment cohort clears a session from the previous cohort and loads the new scoped list. |
| D03 | P0 | PASS | Leader account and private routes | Checked authorized leadership/member destinations, active role guards, revoked access and account actions. |
| D04 | P1 | PASS | Leader drawer and sampled tables, 360px | Checked actionable rows, keyboard/dialog access and no overflow on the sampled mobile views. |
| D05 | P1 | PASS | Leadership overview, selected cohort | Shows live registration, admissions and session context. Review links now retain the cohort for assignments, reports and attendance. |
| D06 | P0 | PASS | Demo leadership members and invitations, desktop/mobile | Verified authorized member details, recent-verification prompt, memberships, invitation list and revoke action. Disposable browser and integration cases exercised promotion, demotion, suspension, restoration, removal, last-leader enforcement and old/new proof. Live verification and email remain under A02 and A07. |
| D07 | P1 | PASS | Semesters, cohorts and enrolments, leader | Created and published a fixture cohort, copied its registration URL, applied capacity and enrolled/withdrew a member. |
| D08 | P0 | PASS | Admissions review, leader, 360px | Approved, rejected and reopened fixture applications, including stale and full-cohort responses. Backend records the decision even when email is unavailable. |
| D09 | P1 | PASS | Roadmap revisions and pinning, leader | Built and reordered a draft by keyboard, published, pinned, tested a stale version and verified historical pinning. |
| D10 | P1 | PASS | Sessions, leader | Materialized and published sessions, changed a schedule, added an extra session and cancelled it. |
| D11 | P0 | BLOCKED | Report editor and exports, leader | Revision, audience, image readiness and real PDF/Markdown exports passed locally. Live image upload and scanner remain unverified. |
| D12 | P0 | PASS | Attendance roster, leader and member, 360px | Edited and batch-saved a roster, verified the stale batch rolled back, and checked unrecorded versus actual statuses. |
| D13 | P0 | BLOCKED | Assignment authoring, leader | Report/project publish, sample/hidden test access and assigned revisions passed. CODE publication is gated by the configured evaluator. |
| D14 | P0 | BLOCKED | Submission review, leader and member | A persisted attempt, stale/offline grade correction and the resulting student grade passed. Live evaluator outage/retry remains unverified. |
| D15 | P0 | BLOCKED | Partner and contract record, leader, 320–1440px | Duplicate, archived history, stale/role checks and scanned fixture attachments passed. Live private PDF upload and download need the configured providers. |
| D16 | P0 | PASS | Audit, leader | Audited document actions appear with allowed details. Member and revoked leader requests were denied. |
| X01 | P1 | PASS | Public, regular, member and leader routes and menus | Checked 148 same-origin link destinations from the rendered pages and exercised actionable menus, drawers, dialogs and core form actions in the role walkthroughs and scenario suite. The provider-dependent controls exposed their availability state. |
| X02 | P1 | PASS | Leadership and member lists, desktop/mobile | In addition to D02, verified page boundaries, filtered reload and First page for membership, invitations, semesters, cohorts, tracks, roadmaps, partners, contracts, reports, audit and the member directory. Tested EAT filters, form errors and distinct empty states. |
| X03 | P0 | PASS | Registration, review, roster and provider errors | Tested pending state, staleness, offline retry with preserved grade input, revoked access and honest delivery failure. |
| X04 | P0 | PASS | Browser Back and denied API actions, fixture member and leader | Back previously showed leadership data after demotion. Private history now reruns the page guards. Verified Back after demotion, cohort withdrawal and leader sign-out. A denied membership action on an already-open page also clears the leadership UI after the role change. |
| X05 | P1 | PASS | 73 rendered route and role combinations, 360/768/1024/1440px and native 200% zoom | Shared grid sizing and wrapping fixed overflow with long unbroken text. The 365 demo rechecks found zero page overflows outside scrollable table and code regions. |
| X06 | P1 | PASS | Public, applicant, member and leader, keyboard and Chromium accessibility tree | Axe passed on 73 rendered surfaces. Verified skip focus, drawer focus containment and restoration, track switching, consent, code tabs and report-editor dialogs. Chromium exposed textual applicant status, named attendance controls, progress values and validation through its accessibility tree. Manual spoken output was outside this browser pass. |
| X07 | P0 | PASS | Code and file interactions | The app shows unavailable evaluator/upload configuration honestly. Tests assert stored changes through real APIs and exercise provider-dependent states with fixtures. |
| X08 | P1 | BLOCKED | Release checks | Production build, lint, typecheck, migration checks, npm audit and all 84 local tests passed. Live email, OAuth completion, uploads and evaluator runs remain open. |

## Reproduce

Start the demo and open each of the three role sessions in its own browser window. For the automated suite, use a disposable migrated database and a separate standalone build with the matching app origin and browser fixture notice. The recheck passed 10 Playwright, 13 HTTP, 44 PostgreSQL integration and 17 unit tests. `npm run build`, `npm run lint`, `npm run typecheck`, `npm run db:check`, `npm run db:generate`, `npm test` and `npm audit --omit=dev` also passed. Drizzle reported no schema changes. [Demo setup](LOCAL-DEMO.md), [local test commands](../backend/LOCAL.md#run-the-checks)

| Check | Reproduction on a disposable app | Expected result after the fix |
| --- | --- | --- |
| N01 | Open any published cohort's registration route and inspect the header link. | Cohorts has `aria-current="location"`. The ClubIQ text wordmark remains visible pending an approved mark. |
| D01 | Choose Next Studio Intake on the leadership overview, then follow Sessions, Assignments, Reports, Attendance and Applications from the sidebar. | Each scoped screen preserves the cohort in the URL and its selector. |
| N02, P05 | Publish an in-window fixture cohort with both privacy settings unset. Open Home, Cohorts and the registration link as a guest and verified applicant. | Home offers Explore cohorts, the card shows Applications paused, and the cohort page explains the notice requirement before asking for sign-in or showing a form. |
| P02 | Publish two roadmaps. Open week 2 in the first roadmap, switch tracks by keyboard, then use Back. | The selected roadmap advertises its current-page state and the deep link returns to the expanded week. |
| D02 | On Assignments, select a session and apply the filter after changing cohorts. On Enrolments, move to roster page 2 and then to page 2 of a matching eligible-member search. | The new cohort list clears the unrelated session. The eligible-member cursor changes independently of the roster cursor. |
| X04 | From Members follow the leadership link to Cohorts, demote the fixture leader, and use Back. With the member-action dialog already open, demote the leader before confirming. | The history entry rechecks access and the denied action refreshes the open page without the leadership content. |
| V06, X05 | Use titles, names, links and source lines with long unbroken text. Check page width and focus at the four viewport widths and at Chromium 200% zoom. | Page text wraps within the viewport and tables and code scroll inside their own regions. |

## Visual evidence

The screenshots are generated local test artifacts. The persistent demo workspaces use fictional records.

| Account | Desktop | Mobile | Additional evidence |
| --- | --- | --- | --- |
| Regular | [Applications](../../test-results/frontend-demo/regular-desktop.png) | [Applications](../../test-results/frontend-demo/regular-mobile.png) | [Registration](../../test-results/frontend-demo/regular-registration-mobile.png) |
| Member | [Overview](../../test-results/frontend-demo/member-desktop.png) | [Overview](../../test-results/frontend-demo/member-mobile.png) | [Account menu](../../test-results/frontend-demo/member-account-menu.png), [code workspace](../../test-results/frontend-demo/member-code-mobile.png) |
| Leader | [Overview](../../test-results/frontend-demo/leader-desktop.png) | [Overview](../../test-results/frontend-demo/leader-mobile.png) | [Account menu](../../test-results/frontend-demo/leader-account-menu.png), [report editor](../../test-results/frontend-demo/leader-report-editor.png) |

[Demo home](../../test-results/frontend-demo/public-desktop.png), [public mobile menu](../../test-results/frontend-demo/public-menu-mobile.png), [desktop code workspace](../../test-results/frontend-demo/member-code.png), [leadership mobile menu](../../test-results/frontend-demo/leader-mobile-menu.png)

Earlier comparison captures are under `test-results/frontend-audit`.

- [Home 1440px](../../test-results/frontend-audit/home-1440.png), [home 360px](../../test-results/frontend-audit/home-360.png), [mobile menu](../../test-results/frontend-audit/mobile-menu.png), [home at 200% zoom](../../test-results/frontend-audit/home-zoom200.png)
- [Sign-in 1440px](../../test-results/frontend-audit/sign-in-1440.png), [sign-in 360px](../../test-results/frontend-audit/sign-in-360.png), [sign-in at 200% zoom](../../test-results/frontend-audit/sign-in-zoom200.png)
- [Member workspace](../../test-results/frontend-audit/member-cohort-switch.jpeg), [leadership overview](../../test-results/frontend-audit/leader-overview.jpeg), [public roadmap](../../test-results/frontend-audit/public-roadmap.jpeg)
- [Admissions review](../../test-results/frontend-audit/admissions-review.jpeg), [report editor](../../test-results/frontend-audit/report-editor.jpeg), [attendance](../../test-results/frontend-audit/attendance-roster.jpeg), [code workspace](../../test-results/frontend-audit/code-editor.jpeg), [denied member route](../../test-results/frontend-audit/member-denied.jpeg)
- [Paused registration at 360px](../../test-results/frontend-audit/registration-paused-360.png), [member overview at 200%](../../test-results/frontend-audit/recheck-member-member-zoom200.png), [leadership overview at 200%](../../test-results/frontend-audit/recheck-leader-leader-zoom200.png), [admissions review at 200%](../../test-results/frontend-audit/recheck-application-leader-zoom200.png)
- [Code workspace at 200%](../../test-results/frontend-audit/recheck-code-member-zoom200.png), [report editor at 200%](../../test-results/frontend-audit/recheck-report-editor-leader-zoom200.png), [contract at 200%](../../test-results/frontend-audit/recheck-contract-leader-zoom200.png)
