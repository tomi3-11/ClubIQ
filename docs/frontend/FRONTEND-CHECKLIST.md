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
- [ ] V02. Display/headings Space Grotesk, body/UI Inter, technical labels/code monospace (or documented approved equivalent); public display 40–80px responsive; workspace page heading 30–36px desktop, standard controls/body 14–16px.
- [ ] V03. Public surface has airy spacing, readable max-width, thin borders, pill CTA/filter controls, restrained sage/lime sections. Private surface uses compact form/table/panel layout, consistent 8–16px rounding and clear hierarchy.
- [ ] V04. Avoid gradient dashboards, excess shadows, ornamental badges/numbers, repeated explanatory copy, stock-photo admin cards, repeated oversized marketing headlines, fake statistics, unapproved logos or images. Use approved assets only.
- [ ] V05. Primary/secondary/destructive actions are clearly different. Semantic status text and tone communicate success/warning/error even without colour. Keyboard focus is visible on green, lime and light surfaces.
- [ ] V06. Shared inputs, controls, cards, tables, dialogs, tabs, status labels, skeletons and errors look and behave consistently. All text and action labels fit; contrast and zoom verified.

## 2. Public navigation, header and footer

Desktop layout (schematic, not a pixel-perfect mock):

```text
┌──────────────────────────────────────────────────────────────────────┐
│ [App Factory mark] ClubIQ     Home  Roadmaps  Cohorts    Sign in    │
│                                                [Join cohort]*       │
└──────────────────────────────────────────────────────────────────────┘
```

*Join cohort is shown only when actual registration is open. On a narrow viewport, condense into the logo and an accessible menu; inside it are the same allowed navigation links and actions. The demo chooser/banner is NOT part of ClubIQ.*

| Header item | Destination/behavior |
|---|---|
| Brand and Home | / |
| Roadmaps | /roadmaps |
| Cohorts | /cohorts |
| Sign in | /sign-in, safe local return path as appropriate |
| Join cohort | /register/[published-open-cohort-slug], or /cohorts when several are open |
| Signed-in CTA | My applications for applicant; Open ClubIQ for active member/leader (real authorized destination) |

- [ ] N01. Brand mark and name are aligned left; navigation is right aligned on desktop; appropriate page link uses an underline/current-page indicator. No dead "Program", "Partners", "Resources" etc. links. Optional editorial pages only if actually implemented and approved; internal partner and report records stay private.
- [ ] N02. Active header CTA reflects real auth state and actual registration availability; signed-out visitor cannot see private links. Correct behavior after sign-in/sign-out/reload.
- [ ] N03. Every link reaches the specified route, using actual published slugs rather than demo IDs; browser Back/Forward and direct reload work. External resource links clearly identified.
- [ ] N04. Mobile menu has an accessible name, opens/closes, traps/restores focus when modal, closes after selecting a link, supports Escape, never clips or causes body horizontal overflow. Current link is obvious.
- [ ] N05. Footer is forest with light text and useful links: Roadmaps, Cohorts, Privacy, approved contact if provided. No placeholder email links, fictional partners, repeated demo claims or private destinations. Reachable from all public pages.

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
| /account | Role-appropriate route into own account/applications |
| /account/applications | Own applications only |
| /account/applications/[id] | Own status/details and allowed pending edit/withdraw |
| /account/profile | Verified email read-only, display name edit and sign out |

- [ ] A01. Exactly three sign-in methods: passwordless personal email magic link, Google, GitHub. No password, password reset, institution SSO, phone login, Facebook, other providers, demo logins or role picker.
- [ ] A02. Magic link goes through Auth.js/Resend. Verify successful email receipt in controlled staging, generic response to prevent enumeration, expired/reused/invalid link and resend/rate-limit feedback. No false "email delivered" claims.
- [ ] A03. Google/GitHub provider buttons trigger actual OAuth. Backend rejects missing/unverified email and configured institutional domains. Student can sign in with a different eligible account if rejected. Account linking cannot silently merge identities.
- [ ] A04. Returning from /register/[slug] or an invite restores the allowed local destination; never accepts arbitrary external return URL.
- [ ] A05. Verified applicant without membership lands on own applications, not /app or /admin. Active member lands /app; active leader /admin unless an authorized return route was requested. Sign-out returns to public page and clears private UI/cache.
- [ ] A06. Pending account layout is minimal and clearly explains application state without showing workspace nav. Approved CTA is displayed only when fresh access is confirmed; rejected/withdrawn does not grant new privileges. Internal reviewer notes never visible.
- [ ] A07. Profile has read-only verified personal email and editable display name; no self-service role change or arbitrary verified-email change. Recent reauth for sensitive actions returns only after genuine verification.

## 4. Public pages and registration

| Route | What must be visible |
|---|---|
| / | Editorial hero with actual App Factory copy, lime cohort CTA, outline Roadmaps CTA, approved image if available, two-track overview, joining steps, footer |
| /roadmaps | Published LeetCode and App Factory learning tracks (and any later published tracks), concise descriptions, week counts when returned |
| /roadmaps/[slug] | Track switcher, title/summary, ordered weeks, meaningful milestones, expandable objectives/topics/resources |
| /cohorts | Published cohorts, dates, registration state, accessible detail links |
| /register/[slug] | Cohort details and dates; personal-email sign-in gate and application form; closed/pending/already-enrolled states |
| /privacy | Actual approved current privacy notice |

- [ ] P01. Home is a real entry point, not localhost scaffold or placeholder dashboard. All primary and secondary CTAs work and no unsupported claim comes from the reference demo.
- [ ] P02. Roadmap shows both tracks when published, uses actual DB weeks and ordered week identifiers, and supports click/keyboard expansion, week jump/deep links, and mobile layout. No assignments, hidden tests, meeting links, roster or scores in public data.
- [ ] P03. A newer public roadmap revision does not rewrite historical pinned cohort content. Unpublished/draft slugs do not leak.
- [ ] P04. Cohort cards reflect published lifecycle and registration window, real date/state, no invented capacity/fees/location. Share link opens correct cohort as anonymous.
- [ ] P05. Registration shows verified personal email read-only, fields Full name, Programme of study, optional Year of study, Motivation; required personal email attestation and privacy acknowledgment with live /privacy link. Required fields and validation visible in context.
- [ ] P06. After submit, status is Pending review, not Enrolled. Duplicate, closed window, invalid email, rejected, withdrawn, approved and already-enrolled states have correct actions. Pending edit/withdraw uses version/confirmation; approval grants access only after backend confirms.

## 5. Member workspace navigation

Desktop:

```text
┌──────────────────────┬────────────────────────────────────────────┐
│ App Factory / ClubIQ │ [Breadcrumb / Page title]    [Account ▾]   │
│ [Cohort switcher ▾]  ├────────────────────────────────────────────┤
│ LEARN                │                                            │
│ Overview             │    Main page: upcoming session, work,      │
│ Roadmap              │    roadmap, reports or relevant content    │
│ Sessions             │                                            │
│ Assignments          │                                            │
│ Progress             │                                            │
│ CLUB                 │                                            │
│ Reports              │                                            │
│ Members              │                                            │
│ ──────────────────── │                                            │
│ My applications      │                                            │
│ Profile / Sign out   │                                            │
└──────────────────────┴────────────────────────────────────────────┘
```

| Sidebar item | Destination |
|---|---|
| Overview | /app?cohort=[id] |
| Roadmap | /app/cohorts/[cohortId]/roadmap |
| Sessions | /app/cohorts/[cohortId]/sessions |
| Assignments | /app/cohorts/[cohortId]/assignments |
| Progress | /app/cohorts/[cohortId]/progress |
| Reports | /app/reports |
| Members | /app/members |
| My applications | /account/applications |
| Profile | /account/profile |
| Sign out | Actual Auth.js sign-out action |

- [ ] M01. Sidebar approx 248px on desktop, compact topbar, active item visible with forest/sage treatment. Mobile menu/drawer preserves links, active cohort and account access. No duplicated nav in every card.
- [ ] M02. Cohort selector lists only eligible cohorts, active preferred, completed labelled read-only. No cohort => still accessible club-wide Reports/Members and link to available cohorts; no broken or fabricated cohort ID. Withdrawn/suspended/removed denied.
- [ ] M03. Switching cohorts changes all relevant routes/data and does not leak another cohort's previous cached content. Deep links check true resource identity; sidebar cannot substitute for authorization.
- [ ] M04. Account menu contains Profile, Sign out and appropriate access to own applications. Leader-workspace switch appears only for authorized leader. No nonfunctional notifications/bells/settings.

## 6. Member pages and learning experience

- [ ] L01. Overview: next actual session, upcoming work with deadline/state, scoped progress counts; no made-up dashboard metrics or repeated CTAs. Empty cohort state actionable.
- [ ] L02. Roadmap: tracks from pinned revision, real week/session/template and assignment links, publish/cancel/history state. Expandable timeline matches public visual language but displays allowed personal progress.
- [ ] L03. Sessions list/detail: track/week/date/status filters, real EAT time, session details, linked authorized assignments/report; cancelled state prevents new work where required.
- [ ] L04. Assignment list: title, track/week, kind, due date, own status/score and context-correct Start / Continue / View. Completed/closed/history read-only; no invented difficulty or grades.
- [ ] L05. Assignment detail contains instructions, deliverables, rubric if provided, deadlines/attempt limit and prior attempts. Correct route /app/assignments/[assignmentId]; own draft /app/assignments/[assignmentId]/work/[submissionId]; attempt /app/submissions/[submissionId].
- [ ] L06. CODE workspace has left problem instructions/public examples and right Monaco editor; assistant-independent coding, language selection from backend, Save state, separate practice Run and graded Finalize, sample/custom stdin, results. Bottom results region resizable or expandable; small viewport uses Problem / Code / Results tabs and fallback textarea.
- [ ] L07. Draft save persists through reload; unsaved change/conflict warning, language replacement confirmation. Async Queued → Running → result with bounded polling and retry feedback; no fake result or hidden test leak. Finalize confirmation, immutable attempt and real grade; provider failure is a system error, not score zero. Practice does not consume final attempt.
- [ ] L08. REPORT/PROJECT forms reflect actual required text/repo/PDF deliverables. PDF <=10 MiB, real upload progress/quarantine/ready/error, authorized download; Save separate from Finalize. No unsafe direct public Blob links or mock scanner success.
- [ ] L09. Progress and own attendance display actual numerator/denominator, score/max, present/absent/excused/late/unrecorded. No missing row marked absent, no roster, public leaderboard or peer grades.
- [ ] L10. Reports library/detail are editorial, readable constrained article width, valid filters, authorized images and links. Member has no export or draft access. Directory shows only minimal member DTO (name/role/approved avatar), no emails, applications, grades or attendance.

## 7. Leader workspace navigation

```text
┌─────────────────────────┬─────────────────────────────────────────┐
│ App Factory / ClubIQ    │ [Breadcrumb]       [Cohort] [Account ▾]  │
│ Overview                ├─────────────────────────────────────────┤
│ CLUB                    │ Page H1 + relevant primary action       │
│ Members                 │ Filter/search bar                        │
│ Cohorts & semesters     │ ┌─────────────────────────────────────┐ │
│ Applications            │ │ Real data table / form / editor      │ │
│ PROGRAMME               │ └─────────────────────────────────────┘ │
│ Roadmaps                │                                         │
│ Sessions                │                                         │
│ Assignments             │                                         │
│ OPERATIONS              │                                         │
│ Reports                 │                                         │
│ Attendance              │                                         │
│ Partners & contracts    │                                         │
│ Audit                   │                                         │
│ Profile / Sign out      │                                         │
└─────────────────────────┴─────────────────────────────────────────┘
```

| Sidebar item | Destination |
|---|---|
| Overview | /admin |
| Members | /admin/members (invites at /admin/members/invites) |
| Cohorts & semesters | /admin/cohorts (semesters at /admin/semesters) |
| Applications | /admin/applications?cohort=[id] |
| Roadmaps | /admin/roadmaps |
| Sessions | /admin/sessions?cohort=[id] |
| Assignments | /admin/assignments?cohort=[id] |
| Reports | /admin/reports |
| Attendance | /admin/attendance?cohort=[id] |
| Partners & contracts | /admin/partners |
| Audit | /admin/audit |
| Profile | /account/profile |
| Sign out | Actual Auth.js sign-out action |

- [ ] D01. Distinct leader shell with consistent brand, grouped links, actual cohort/semester selection, breadcrumbs, primary contextual action. Active menu selection correct on nested detail/edit views.
- [ ] D02. Cohort-required lists show a selection/empty state when none; no unimplemented global endpoints. Filters, pagination, returned counts and search correspond to actual backend capability. Table row actions and links work; no empty detail views.
- [ ] D03. Account menu supports switch to authorized member experience, Profile and Sign out. Role checks apply to routes, API requests and data; nonleaders cannot see or access leader menus/records even if they know a URL.
- [ ] D04. Mobile sidebar and tables work without page overflow, use drawer/card layouts where necessary; confirmations/restoration preserve focus and current context.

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
- [ ] D14. Submission review (/admin/assignments/[assignmentId]/submissions, /admin/submissions/[submissionId]): actual user/attempt/status/immutable work, rubric/score/feedback, audited override reason, explicit retry on system failure with saved source; no impersonation or fabricated marks. Cohort progress scoped.
- [ ] D15. Partners & contracts (/admin/partners, /admin/partners/[partnerId], /admin/contracts/[contractId]): partner record, contact info, contract dates/state, approved private PDF document versions, authorized download and archive. No public partner list, unsupported signatures, payments or persistent public file URL.
- [ ] D16. Audit (/admin/audit): safe event details, actor/action/time/resource filters where supported, cursor pagination, read-only; sensitive contents not in metadata. No links to inaccessible data.

## 9. All interaction, accessibility and state checks

- [ ] X01. Every button, menu item, row action, breadcrumb, logo and link has an intentional destination/action. No href="#" placeholders, inert click handlers, dead buttons or missing routes. Disabled control has meaningful reason when relevant.
- [ ] X02. Filters/data pagination work, selected query preserved through navigation; no empty table confused with failed request. Form fields match actual schema, validation and error location; EAT displayed with explicit dates; null/unknown is honest.
- [ ] X03. Loading, empty, validation, permission denied/not found, stale version conflict, rate limit, offline/provider unavailable, unsaved content and submit-pending states deliberately designed. Destructive actions show confirmation and real result; retry does not duplicate mutation.
- [ ] X04. All user journeys work through browser Back/Forward/refresh and copied deep links; login redirect safe, no visible broken 404s on intended destinations. Role changes clear sensitive cache. No secrets/hidden tests/public private data.
- [ ] X05. At 360/768/1024/1440px and 200% zoom no clipping, overlapping, offscreen forms or body overflow; long titles/names wrap; table/code can scroll inside labelled region. Interaction targets comfortable (~44px).
- [ ] X06. Keyboard: skip link, visible focus, logical tab order, accessible names for icon-only controls, proper tab/accordion/menu semantics, dialog trap/restore, input and error association, reduced motion. Screen reader can interpret status and progress without colour.
- [ ] X07. Production capability gates show honest disabled/unavailable states for evaluator/upload scanning. API/data-backed behavior not static fixtures. No invented data, fake success alerts or claims of working integrations based solely on mocks.
- [ ] X08. Run lint, typecheck, component/integration tests, browser end-to-end journeys and production build. Report actual commands/results, staging checks for real OAuth/magic link, upload/evaluator when configured; manual checks not replaced by passing build.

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
