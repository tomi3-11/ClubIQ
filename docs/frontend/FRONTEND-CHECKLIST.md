# ClubIQ — frontend acceptance checklist

**Date:** 22 December 2026  
**Purpose:** Post-implementation visual, navigational and functional audit. Place this in `docs/frontend/FRONTEND-CHECKLIST.md`. It supplements, not replaces, the numbered frontend/backend specifications.

## 0. Review instructions for the agent

Read `docs/frontend/README.md`, `01-design-system.md`, `02-shell-routing.md` and the relevant page specification(s); use `11-integration-qa.md` for release QA. Inspect the actual source and run the app. Audit the rendered interface, not just JSX, lint output or screenshots of one happy path.

- Use isolated seeded test accounts/data: anonymous visitor, verified applicant (pending/rejected/approved), active member of cohort A, member of cohort B, completed enrolment, suspended/removed member, active leader. Never mutate real students, grades or contracts to test the UI.
- Exercise actual navigation and operations in a browser at 1440, 1024, 768 and 360px; use 200% zoom and keyboard-only navigation. Inspect long names/titles and empty/error states.
- Every check gets **PASS**, **FAIL**, **BLOCKED** (with reason), or **N/A** (only when genuinely out of scope for the completed phase). Record route, role, viewport, steps/evidence and expected vs actual. Do not mark a mocked provider as passed in production.
- Priorities: P0 = authorization/data exposure, inaccessible core flows, false success or data loss; P1 = broken link/action, missing page, incorrect form/state/control, unusable responsive/accessibility behavior; P2 = polish/visual inconsistency. P0/P1 block release for the implemented scope. Fix issues rather than merely list them, if authorized; retest after fixes.
- Do not add a password login, third-party OAuth, new backend route, public private-content page, notification system or unrelated feature to make a check pass. Flag actual contract discrepancies. Hidden or disabled unavailable features must be explained where relevant; no empty destination links.

## 1. Visual identity (all routes)

**Expected:** Maker Studio-inspired editorial public experience and calmer, denser private workspace, visibly from the same App Factory design system. Light theme by default.

| Token | Value | Expected usage |
|---|---|---|
| Canvas | #F8FBF5 | Main background |
| Ink | #183C30 | Headings/text |
| Primary | #184D3B | Forest buttons, active navigation, footer |
| Accent | #D5F26B | Important public CTA/limited highlights, dark text |
| Sage | #EAF1E8 | Selected week, subtle panels/cards |
| Surface | #FFFFFF | Editor/panel/dialog |
| Muted | #53645C | Secondary text |
| Border | #D2DCD2 | Dividers/cards |
| Control boundary | #778C7D | Inputs/interactive outlines |

- [ ] V01. All pages use shared semantic design tokens, not conflicting page-specific palettes; no white text on lime.
- [ ] V02. Public pages use 'Space Grotesk', Arial, sans-serif throughout, with responsive display type up to 88px in the Home hero. Workspaces use Space Grotesk for headings, Inter for body and controls, and monospace for code. Desktop workspace headings are 30–36px and standard controls and body text are 14–16px.
- [ ] V03. Public surface has airy spacing, readable max-width, thin borders, pill CTA/filter controls, restrained sage/lime sections. Private surface uses compact form/table/panel layout, consistent 8–16px rounding and clear hierarchy.
- [ ] V04. Avoid gradient dashboards, excess shadows, ornamental badges/numbers, repeated explanatory copy, stock-photo admin cards, repeated oversized marketing headlines, fake statistics, unapproved logos or images. Use approved assets only.
- [ ] V05. Primary/secondary/destructive actions are clearly different. Semantic status text and tone communicate success/warning/error even without colour. Keyboard focus is visible on green, lime and light surfaces.
- [ ] V06. Shared inputs, controls, cards, tables, dialogs, tabs, status labels, skeletons and errors look and behave consistently. All text and action labels fit; contrast and zoom verified.

## 2. Public navigation, header and footer

Desktop order

```text
App Factory   Home  Programs  Roadmaps  Sessions  Resources  Community  Partners    Sign in   [Join cohort]
```

| Header item | Expected destination |
|---|---|
| Brand and Home | Home at / |
| Programs | /programs with the two tracks, expectations and marking criteria |
| Roadmaps | Published curricula at /roadmaps |
| Sessions | /sessions with upcoming dates and the published semester schedule |
| Resources | /resources with searchable learning materials and guides |
| Community | /community with projects, documented accomplishments and historical industry experiences |
| Partners | /partners with contribution opportunities and editable proposals |
| Sign in | /sign-in with a safe local return path where applicable |
| Join cohort | /register/[published-Friday-Studio-slug] only while registration is available |
| Signed-in action | Open ClubIQ for regular users and active members or leaders. My applications for suspended or removed users. |

- [ ] N01. The brand sits on the left. All seven destinations appear in order and the current page or section is clear. No private report, contract or student record appears in public navigation.
- [ ] N02. Sign in and Join cohort are separate. Show Join cohort only for a published, open Friday Studio intake with a privacy notice. Test an unrelated open cohort, a closed Studio intake and a missing notice. Wednesday LeetCode and DSA requires no registration. Check sign-in, sign-out and reload.
- [ ] N03. Follow every destination to implemented content with the correct published slug or section. Check direct navigation, reload, Back and Forward.
- [ ] N04. The mobile menu exposes the same links and actions. It supports Escape, restores focus, closes after selection, and fits at 360px. Modal workspace drawers contain focus.
- [ ] N05. A forest footer offers learning links, community and partner information, Friday Studio details, privacy and a working Back to top link. Use approved contact information only.
- [ ] N06. In local development, toggle Demo mode on, open a sample assignment, switch between Regular, Member and Leader, and verify access denial across roles. Toggle off and verify the previous login still works for pages and API requests. Confirm production has no toolbar or demo session route. Use normal sign-in for end-to-end authentication checks.

## 3. Sign-in, applicant and account experience

Expected sign-in panel:

```text
                     [App Factory / ClubIQ]
                         Sign in to ClubIQ
             Use a verified personal email, not your USIU email.

             Personal email
             [ name@example.com                      ]
             [ Send sign-in link                     ]

                               or

             [ Continue with Google                  ]
             [ Continue with GitHub                  ]

             View cohorts       Privacy
```

Branding, heading, centered narrow form, accessible labels, forest primary button, outline OAuth buttons with approved provider icons. No decorative second hero required.

| Account route | Expected |
|---|---|
| /sign-in | Email magic link, Google OAuth, GitHub OAuth only |
| /auth/check-email | Generic check-email confirmation; resend only as permitted |
| /auth/error | Clear expired/invalid link, provider, unverified/blocked email or rate-limit recovery |
| /invite/accept | Verify correct invited personal email; valid/expired/revoked/mismatch states |
| /account | After sign-in, open the authorized portal. An explicit visit opens the restricted overview for a regular user or My applications for an existing membership. |
| /app for a regular user | Friday Studio registration or current application status, with personal account navigation only |
| /account/applications | Own applications only |
| /account/applications/[id] | Own status/details and allowed pending edit/withdraw |
| /account/profile | Portal settings with read-only verified email, editable display name, membership status and sign out |

- [ ] A01. Exactly three sign-in methods: passwordless personal email magic link, Google, GitHub. No password, password reset, institution SSO, phone login, Facebook, other providers, demo logins or role picker.
- [ ] A02. Magic link goes through Auth.js/Resend. Verify successful email receipt in controlled staging, generic response to prevent enumeration, expired/reused/invalid link and resend/rate-limit feedback. No false "email delivered" claims.
- [ ] A03. Google/GitHub provider buttons trigger actual OAuth. Backend rejects missing/unverified email and configured institutional domains. Student can sign in with a different eligible account if rejected. Account linking cannot silently merge identities.
- [ ] A04. Returning from /register/[slug] or an invite restores the allowed local destination; never accepts arbitrary external return URL.
- [ ] A05. Regular users and active members land on /app and active leaders on /admin unless an authorized return route was requested. Suspended and removed users retain only personal account access. Sign-out clears private UI and returns home.
- [ ] A06. A regular user sees only Overview, Account settings and My applications in the sidebar, drawer and page finder. Opening member content directly returns to /app. Private APIs and leadership routes deny access.
- [ ] A06a. Show the Friday Studio application link only when the published intake is open and the privacy notice is available. Check missing, paused and closed states. An existing application opens its own detail page. Pending, withdrawn and rejected applications grant no access. Open cohort requires confirmed membership and enrolment. Internal reviewer notes stay private.
- [ ] A07. Account settings stay in the portal. Verify save, cancel, unsaved edits, stale version recovery, header name refresh and sign out. Users cannot change their role or verified email. Sensitive actions requiring recent verification still enforce it.

## 4. Public pages and registration

| Route | What must be visible |
|---|---|
| / | Programme introduction, Friday cohort and Roadmaps links, captioned illustrations, two learning tracks, 2026 accomplishments and the Spring 2027 cohort |
| /programs | Two weekly schedules, learning method, independent workload, separate assessment breakdowns and Friday-only registration status |
| /roadmaps | Interactive published curriculum, switcher, week count, milestone links and catalogue fallback |
| /roadmaps/[slug] | Track switcher, title/summary, ordered weeks, meaningful milestones, expandable objectives/topics/resources |
| /sessions | Upcoming sessions, track filters, monthly timetable in EAT and session details |
| /resources | Search and category filters, result count, weekly roadmap links and online guides |
| /community | Peer learning, 2026 outcomes, accelerator selections and industry experiences |
| /partners | Ways to contribute, proposal templates and planning guidance |
| /cohorts | Published cohorts, dates, registration state, accessible detail links |
| /register/[slug] | Cohort details and dates; personal-email sign-in gate and application form; closed/pending/already-enrolled states |
| /privacy | Actual approved current privacy notice |

- [ ] P01. Home is a real entry point, not localhost scaffold or placeholder dashboard. All primary and secondary CTAs work and no unsupported claim comes from the reference demo.
- [ ] P02. Roadmap shows both tracks when published, uses actual DB weeks and ordered week identifiers, and supports keyboard and pointer expansion, phase filtering, week jumps, copying and reopening links, and mobile layout. No assignments, hidden tests, meeting links, roster or scores in public data.
- [ ] P03. A newer public roadmap revision does not rewrite historical pinned cohort content. Unpublished/draft slugs do not leak.
- [ ] P04. Cohort details reflect the published lifecycle, dates and registration window. Verify anonymous share links. Only Friday Studio accepts registration. No invented capacity, fees or location.
- [ ] P05. Registration shows verified personal email read-only, fields Full name, Programme of study, optional Year of study, Motivation; required personal email attestation and privacy acknowledgment with live /privacy link. Required fields and validation visible in context.
- [ ] P06. After submit, status is Pending review, not Enrolled. Duplicate, closed window, invalid email, rejected, withdrawn, approved and already-enrolled states have correct actions. Pending edit/withdraw uses version/confirmation; approval grants access only after backend confirms.

- [ ] P07. Verify all published dates, cancellations, track filters and empty states. Check that session details open the matching public week and that Wednesday sessions have no signup.
- [ ] P08. Combine resource search and category filters, clear empty results and follow guide links. Check keyboard access, Escape and focus return in both pages’ dialogs. Confirm the absence of private documents and unpublished topics.
- [ ] P09. Check the three accelerator selections and the 2026 outcomes against approved material. Confirm that team members stay private, historical visits imply no sponsorship and both footer anchors land on the right section.
- [ ] P10. Open each contribution template, edit and copy it, then close and reopen. Check keyboard focus and verify that ClubIQ discards edits without sending them. Verify that the page never reads the partner registry.

## 5. Member workspace navigation

Member navigation at desktop width

```text
┌──────────────────────┬──────────────────────────────────────────────────┐
│ ClubIQ / App Factory │ [Collapse] [Cohort ▾]  [Find a page] [Account ▾] │
├──────────────────────┼──────────────────────────────────────────────────┤
│ LEARN                │ Page title and enrolment           View roadmap  │
│ Overview             │                                                  │
│ Roadmap              │ Next session or assignment                       │
│ Sessions             │                                                  │
│ Assignments          │ Upcoming assignments              Track progress │
│ Progress             │                                                  │
│ CLUB                 │ Recent reports                                   │
│ Reports              │                                                  │
│ Members              │                                                  │
└──────────────────────┴──────────────────────────────────────────────────┘
```

| Sidebar or Account menu | Destination |
|---|---|
| Overview | /app or /app?cohort=[id] |
| Roadmap | /app/cohorts/[cohortId]/roadmap |
| Sessions | /app/cohorts/[cohortId]/sessions |
| Assignments | /app/cohorts/[cohortId]/assignments |
| Progress | /app/cohorts/[cohortId]/progress |
| Reports | /app/reports |
| Members | /app/members |
| My applications | /account/applications |
| Account settings | /account/profile |
| Leadership workspace (active leaders) | /admin |
| Sign out | Actual Auth.js sign-out action |

- [ ] M01. Sidebar approx 248px on desktop, compact topbar, active item visible with forest/sage treatment. Mobile menu/drawer preserves links, active cohort and account access. No duplicated nav in every card.
- [ ] M02. The cohort selector lists only eligible cohorts, prefers active enrolments and marks completed ones read-only. Active members without an eligible cohort can still use Reports and Members. Withdrawn enrolments grant no cohort access.
- [ ] M03. Switching cohorts changes all relevant routes/data and does not leak another cohort's previous cached content. Deep links check true resource identity; sidebar cannot substitute for authorization.
- [ ] M04. The Account menu contains Account settings, My applications and Sign out. Only active leaders see the workspace switch. Personal pages keep the correct navigation on phones and desktops.
- [ ] M05. The sticky header reaches the right edge. Collapsing the sidebar retains the selected page, shows icon labels on hover and focus, and survives a reload. The drawer shows full labels, closes after selection and restores focus on dismissal or resize.
- [ ] M06. Find a page shows the same destinations as the current sidebar. Test Ctrl+K and ⌘K, arrow selection, Enter, an empty result and Escape. Editor shortcuts and unsaved changes still work.

## 6. Member pages and learning experience

- [ ] L01. The overview shows the next published session or a relevant assignment. Work without a deadline follows dated work. Resume opens the member's current draft. Cancelled sessions and completed enrolments offer no prompt to continue work. A second draft preserves the submitted count. An empty enrolment list links to available Friday cohorts.
- [ ] L02. Roadmap: tracks from pinned revision, real week/session/template and assignment links, publish/cancel/history state. Expandable timeline matches public visual language but displays allowed personal progress.
- [ ] L03. Sessions list/detail: track/week/date/status filters, real EAT time, session details, linked authorized assignments/report; cancelled state prevents new work where required.
- [ ] L04. Assignment list: title, track/week, kind, due date, own status/score and context-correct Start / Continue / View. Completed/closed/history read-only; no invented difficulty or grades.
- [ ] L05. Assignment detail contains instructions, deliverables, rubric if provided, deadlines/attempt limit and prior attempts. Correct route /app/assignments/[assignmentId]; own draft /app/assignments/[assignmentId]/work/[submissionId]; attempt /app/submissions/[submissionId].
- [ ] L06. Code assignments show instructions, examples, language selector, editor, save state and Submit for review. Small screens offer Problem and Code tabs. Evaluation appears below the editor with Manual review only visible.
- [ ] L07. Check save, reload, language switching, conflict handling, confirmation and immutable code. Verify pending review, reviewer name, EAT time, score, line comments, Extra notes and review history. Verify no automated submission or practice runs.
- [ ] L08. REPORT/PROJECT forms reflect actual required text/repo/PDF deliverables. PDF <=10 MiB, real upload progress/quarantine/ready/error, authorized download; Save separate from Finalize. No unsafe direct public Blob links or mock scanner success.
- [ ] L09. Progress and own attendance display actual numerator/denominator, score/max, present/absent/excused/late/unrecorded. No missing row marked absent, no roster, public leaderboard or peer grades.
- [ ] L10. Reports library/detail are editorial, readable constrained article width, valid filters, authorized images and links. Member has no export or draft access. Directory shows only minimal member DTO (name/role/approved avatar), no emails, applications, grades or attendance.

## 7. Leader workspace navigation

```text
┌─────────────────────────┬──────────────────────────────────────────────────┐
│ ClubIQ / App Factory    │ [Collapse] [Cohort ▾]  [Find a page] [Account ▾] │
├─────────────────────────┼──────────────────────────────────────────────────┤
│ Overview                │ Leadership overview         View cohort progress │
│ CLUB                    │                                                  │
│ Members                 │ Cohort, enrolment and registration               │
│ Invitations             │                                                  │
│ Semesters               │ Pending applications      Next published session │
│ Cohorts                 │                                                  │
│ Applications            │                           Review cohort work     │
│ PROGRAMME               │                                                  │
│ Roadmaps                │                                                  │
│ Sessions                │                                                  │
│ Assignments             │                                                  │
│ OPERATIONS              │                                                  │
│ Reports                 │                                                  │
│ Attendance              │                                                  │
│ Partners & contracts    │                                                  │
│ Audit                   │                                                  │
└─────────────────────────┴──────────────────────────────────────────────────┘
```

| Sidebar or Account menu | Destination |
|---|---|
| Overview | /admin or /admin?cohort=[id] |
| Members | /admin/members |
| Invitations | /admin/members/invites |
| Semesters | /admin/semesters |
| Cohorts | /admin/cohorts |
| Applications | /admin/applications?cohort=[id] |
| Roadmaps | /admin/roadmaps |
| Sessions | /admin/sessions?cohort=[id] |
| Assignments | /admin/assignments?cohort=[id] |
| Reports | /admin/reports or /admin/reports?cohortId=[id] |
| Attendance | /admin/attendance?cohort=[id] |
| Partners & contracts | /admin/partners |
| Audit | /admin/audit |
| Account settings | /account/profile |
| My applications | /account/applications |
| Member workspace | /app |
| Sign out | Actual Auth.js sign-out action |

- [ ] D01. Distinct leader shell with consistent brand, grouped links, actual cohort/semester selection, breadcrumbs, primary contextual action. Active menu selection correct on nested detail/edit views.
- [ ] D02. Cohort-required lists show a selection/empty state when none; no unimplemented global endpoints. Filters, pagination, returned counts and search correspond to actual backend capability. Table row actions and links work; no empty detail views.
- [ ] D03. Active leaders can switch to the member view. Account settings and My applications retain that view through pagination, application details and profile edits. Check both workspaces and confirm that nonleaders cannot access leadership routes, menus, API calls or records.
- [ ] D04. Mobile sidebar and tables work without page overflow, use drawer/card layouts where necessary; confirmations/restoration preserve focus and current context.
- [ ] D04a. Repeat M05 and M06 as a leader. Open Audit on a short screen. Its active link and compact label stay visible. The pending queue, session, attendance, report and progress links use the selected cohort. Check empty and populated queues.

## 8. Leader pages and workflows

- [ ] D05. Overview (/admin): real selected cohort, registration status, current actions based on available pending applications, sessions, reports, reviews. No fake chart or totals from partially paginated data.
- [ ] D06. Members (/admin/members and /admin/members/[userId]): leader-only email/status/role, user detail, invite/remove/suspend/restore/promote/demote with recent auth where required, last-active-leader rule, scoped enrolment history. Invite list/revoke works, no token shown.
- [ ] D07. Semesters (/admin/semesters) and cohorts (/admin/cohorts, /new, /[cohortId]): create/edit, publish/activate/complete/archive, registration window/enable/close, share real public URL. Enrolments /admin/cohorts/[cohortId]/enrolments and progress /progress reachable. Capacity, version and lifecycle errors shown.
- [ ] D08. Applications (/admin/applications and /admin/applications/[applicationId]): cohort/status/search, verified identity/application fields, internal note separately labelled, public decision message separately labelled, Approve/Reject and permitted Reopen, confirmation and old/new status, actual decision despite email outage.
- [ ] D09. Roadmaps (/admin/roadmaps, /new, /[roadmapId], /[roadmapId]/revisions/[revisionId]): tracks, draft builder with ordered weeks and session templates, keyboard reorder, Save, authorized Preview, Publish/Unpublish, previous revision read-only, explicit pinned cohort behavior. Cohort rollout under /admin/cohorts/[cohortId]/roadmaps.
- [ ] D10. Sessions (/admin/sessions, /admin/cohorts/[cohortId]/sessions/new, /admin/sessions/[sessionId]): create/edit actual schedule and location, separate publish/complete/cancel actions, extra/rescheduled sessions; correctly linked assignments, attendance and session report.
- [ ] D11. Reports (/admin/reports, /new, /[reportId], /[reportId]/revisions/[revisionId]): editorial blog-style Tiptap editor, safe images, title/summary, Save draft/Preview/Publish, revision and visibility controls. PDF or Markdown export of actual revision/filtered collection; no unsupported DOCX or fake download. Drafts and leader-only visibility hidden from members.
- [ ] D12. Attendance (/admin/attendance, /admin/sessions/[sessionId]/attendance): real roster, explicit status selector and optional note, atomic batch Save, unrecorded distinguished, version conflict handled. Members see own only.
- [ ] D13. Assignments (/admin/assignments, /admin/sessions/[sessionId]/assignments/new, /admin/assignments/[assignmentId] and /revisions/[revisionId]): kind, instructions/rubric, deliverables, schedule, starter languages, version/publish/close/archive. Hidden test editor at /revisions/[revisionId]/tests (under assignment) distinguishes SAMPLE/HIDDEN, actual weights/count, draft only, student safe preview; no hidden data on generic review route.
- [ ] D14. Review submitted code with line comments, extra notes and a score. Check self-grading denial, draft privacy, stale handling, private correction reasons and scoped progress. Keep original code unchanged.
- [ ] D15. Partners & contracts (/admin/partners, /admin/partners/[partnerId], /admin/contracts/[contractId]): partner record, contact info, contract dates/state, approved private PDF document versions, authorized download and archive. No public partner list, unsupported signatures, payments or persistent public file URL.
- [ ] D16. Audit (/admin/audit): safe event details, actor/action/time/resource filters where supported, cursor pagination, read-only; sensitive contents not in metadata. No links to inaccessible data.

## 9. All interaction, accessibility and state checks

- [ ] X01. Every button, menu item, row action, breadcrumb, logo and link has an intentional destination/action. No href="#" placeholders, inert click handlers, dead buttons or missing routes. Disabled control has meaningful reason when relevant.
- [ ] X02. Filters/data pagination work, selected query preserved through navigation; no empty table confused with failed request. Form fields match actual schema, validation and error location; EAT displayed with explicit dates; null/unknown is honest.
- [ ] X03. Loading, empty, validation, permission denied/not found, stale version conflict, rate limit, offline/provider unavailable, unsaved content and submit-pending states deliberately designed. Destructive actions show confirmation and real result; retry does not duplicate mutation.
- [ ] X04. All user journeys work through browser Back/Forward/refresh and copied deep links; login redirect safe, no visible broken 404s on intended destinations. Role changes clear sensitive cache. No secrets/hidden tests/public private data.
- [ ] X05. At 360/768/1024/1440px and 200% zoom no clipping, overlapping, offscreen forms or body overflow; long titles/names wrap; table/code can scroll inside labelled region. Interaction targets comfortable (~44px).
- [ ] X06. Keyboard: skip link, visible focus, logical tab order, accessible names for icon-only controls, proper tab/accordion/menu semantics, dialog trap/restore, input and error association, reduced motion. Screen reader can interpret status and progress without colour.
- [ ] X07. Code review is manual only. Uploads require scanning. Check the actual API-backed flow and availability messages.
- [ ] X08. Run lint, typecheck, component and integration tests, end-to-end journeys and the production build. Verify staging authentication and uploads separately. Record visual review.

## 10. Agent audit output format

Return a short summary plus a reproducible issue table. Include:
- Scope: phase(s), branch/commit, environment, roles and viewports actually tested.
- Counts: passed / failed / blocked / not applicable. Do not count untested items as passes.
- Visual evidence for public header + mobile menu, sign-in page, member shell and admin shell; then representative roadmap, code editor, admissions review, report editor and error/empty states for the scope. Use fictional test data; never capture real student details, secrets or private contracts.
- Actual broken routes, navigation labels, mismatched theme tokens, incorrect auth options/state, accessibility/overflow and contract mismatches.
- Severity and corrective action; retest results and residual blockers.
- Release decision: PASS only when applicable P0/P1 checks pass and no core flow is blocked; otherwise NOT READY.

| Check ID | Priority | Result | Route / role / width | Expected vs actual / reproduction | Fix / retest |
|---|---|---|---|---|---|
| N01 | P1 | PASS/FAIL/BLOCKED/N/A | e.g. / · anonymous · 1440 | Actual observed behavior | Evidence or fix |

**Important:** This document describes the expected product. It does not certify that the current repository implementation meets it.
