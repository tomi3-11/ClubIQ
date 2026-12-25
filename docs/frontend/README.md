# ClubIQ — frontend specification

**Version:** 1.0 (proposed)  
**Product:** App Factory, USIU-Africa  
**Date:** 21 December 2026  
**Companion:** `../backend/README.md` and the existing backend phase documents.

## Objective

The public experience should feel like App Factory's Maker Studio design: a confident editorial learning community, generous spacing, warm green-tinted canvas, forest-green headings and purposeful lime accents. The authenticated product is an extension of the same identity, not a generic analytics dashboard. It is a practical workspace for students and leaders.

The supplied reference is https://app-factory-five-demos.shadrackmaku.chatgpt.site/studio/ and nine attached screenshots (home/footer, program, roadmap, session cards, resource shelf, community, partners and cohorts). The screenshots are the visual reference; their demo navigation, sample programme dates/content and unconfirmed partnership claims are not production data. Translate the visual vocabulary into an original ClubIQ product interface; do not copy unapproved imagery, logos or a second designer's source code. Use App Factory-owned assets or approved replacements.

## Three experiences

1. **Public:** Home, both published curriculum tracks, cohort information and shareable registration page; clear routes into sign-in.
2. **Applicant/member:** Verified identity and application status; active members have a cohort-specific learning workspace, schedule, assignments, code practice/evaluation, reports, attendance, progress and minimal directory. Completed enrolments are read-only; withdrawn members cannot read cohort material.
3. **Leadership:** A calm, dense workspace for members, admission decisions, semester/cohort setup, roadmap revisions, sessions, reports, attendance, assignments, grading, partners/contracts and audit.

Public navigation follows the [shell specification](02-shell-routing.md) in this order — Home, Programs, Roadmaps, Sessions, Resources, Community, Partners. Sign in and Join cohort are separate actions. Only Friday Studio accepts cohort registrations, with intakes following USIU-Africa semesters. Wednesday LeetCode and DSA requires no registration. Publish approved material only. Keep private reports, student details, meeting links and partner records out of public pages.

## Frontend implementation stack

Next.js App Router + React + TypeScript, within the same existing Next.js application as the backend. Use CSS custom properties for theme; Tailwind CSS if already in the project or as the proposed utility layer. Prefer existing accessible UI primitives or Radix-style headless primitives with custom App Factory styling; Lucide icons. Use shared Zod schemas, React Hook Form for substantial forms, and a scoped data-query library (e.g. TanStack Query) only when interactive state benefits; server components for authorized read-first pages. Tiptap and Monaco are loaded only where needed. Do not install duplicate frameworks or build a second frontend deployment. Exact dependencies follow existing repo and pinned lockfile.

## Implementation sequence

| Phase | Document | Backend dependency | Output |
|---|---|---|---|
| F01 | [01-design-system.md](01-design-system.md) | 01 | Palette, typography, component primitives, responsive rules |
| F02 | [02-shell-routing.md](02-shell-routing.md) | 01–03 | Public shell, private layouts, role routing, shared data/error patterns |
| F03 | [03-public-admissions.md](03-public-admissions.md) | 02–04 | Public homepage, roadmaps, cohorts, sign-in and application flow |
| F04 | [04-member-learning.md](04-member-learning.md) | 03–06 | Member dashboard, cohort week schedule, reports, assignments, progress |
| F05 | [05-code-workspace.md](05-code-workspace.md) | 06–07 | Student Monaco workspace, file/report submissions, async run results |
| F06 | [06-admin-members-admissions.md](06-admin-members-admissions.md) | 02–03 | Admin dashboard, member admin, semesters, cohorts, application review |
| F07 | [07-admin-curriculum.md](07-admin-curriculum.md) | 04 | Tracks, roadmap revisions, cohort schedule management |
| F08 | [08-admin-reports-attendance.md](08-admin-reports-attendance.md) | 05 | Blog-style editor, revision/visibility workflows, exports, attendance |
| F09 | [09-admin-assignments-review.md](09-admin-assignments-review.md) | 06–07 | Assignment authoring, hidden tests, reviews, evaluation retry |
| F10 | [10-admin-partners-audit.md](10-admin-partners-audit.md) | 08, 01 | Partner registry, private contracts, audit |
| F11 | [11-integration-qa.md](11-integration-qa.md) | all relevant phases | Accessibility, visual QA, end-to-end flows, production gates |

F01–F02 establish reusable foundations. F03–F04 and F06 can follow their backend dependencies, then F05/F07–F10. Apply F11 checks during each phase. Do not build screens backed by missing production APIs; disabled functionality may be clearly indicated, never simulated as real success.

## Coding agent workflow

Give the agent one numbered spec (or one named work package within it) at a time:

> Implement frontend F03 only. Read docs/frontend/README.md, 01-design-system.md and 03-public-admissions.md. Refer to 02-shell-routing.md for routing/shared component rules, and the necessary sections of docs/backend/02-identity-members.md, 03-admissions.md and 04-roadmaps-sessions.md. Inspect existing implementation and types; do not invent backend routes or change permissions to fit the UI. Follow AGENTS.md. Implement pages, reusable components, real API wiring and tests; test desktop/mobile and role/empty/error states. Run lint, typecheck, tests and build. Update docs/frontend/IMPLEMENTATION.md. Stop after F03's acceptance criteria pass.

Each document is an implementation unit, not a mandate to implement the whole product in one shot. Use a fresh context when starting a phase; read the handoff log and inspect the code instead of pasting all docs. Review and commit each passing slice. If current backend implementation differs, document and resolve the discrepancy before coding, rather than silently inventing an API.

## Pending design choices

- Light theme is the v1 default and only required product theme. A dark editor preference is optional; global dark mode is deferred.
- Use 'Space Grotesk', Arial, sans-serif throughout the public site. Workspaces use Space Grotesk headings, Inter body text and monospace for code.
- Public copy, approved App Factory images/wordmark, privacy notice and official contact details require confirmation.
- No public reports, partner records, student leaderboards, forums, chat, payment, AI grading or e-signature in MVP.
- The private sidebar and code/editor interfaces are original designs adapted to the reference aesthetic; they are not present in the reference.

Use [IMPLEMENTATION.md](IMPLEMENTATION.md) as the handoff. Pages are only done when accessible, responsive, backed by actual API data, and the relevant backend authorization rules are tested.
