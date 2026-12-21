# ClubIQ frontend implementation handoff

Use one implementation task per phase/work package. Keep this concise and update after each verified change; actual backend and source are authoritative.

| Phase | Status | Commit/PR | Routes implemented | Test results / blockers |
|---|---|---|---|---|
| F01 Design system | Shared styles and primitives implemented | `neil/overhaul/base` | Tailwind utilities, theme tokens and shared components | Development gallery retired |
| F02 Shell/routing | Partial | `neil/overhaul/base` | Public header, footer and mobile menu | Account and private layouts pending |
| F03 Public/admissions | Partial | `neil/overhaul/base` | `/`, `/roadmaps`, `/roadmaps/[slug]`, `/cohorts` | Registration, sign-in, account pages and approved privacy notice pending |
| F04 Member learning | Not started | — | — | — |
| F05 Code workspace | Not started | — | — | — |
| F06 Admin members/cohorts | Not started | — | — | — |
| F07 Admin curriculum | Not started | — | — | — |
| F08 Admin reports/attendance | Not started | — | — | — |
| F09 Admin assignments/review | Not started | — | — | — |
| F10 Partners/audit | Not started | — | — | — |
| F11 Integration/QA | Not started | — | — | — |

## Latest handoff

- F01a–F01c. The root layout loads shared tokens, semantic component styles and self-hosted Space Grotesk and Inter. The variable font packages use the SIL Open Font License 1.1. [Space Grotesk](https://fontsource.org/fonts/space-grotesk/about) and [Inter](https://fontsource.org/fonts/inter/about)
- Components in `src/components/ui` cover actions, labeled fields, sorting and cursor controls, navigation, feedback, files and progress. Radix handles accordion, tabs, menus and dialog focus. File selection validates type and size locally. Callers supply progress, verification and readiness from the upload service when that phase is implemented.
- Tailwind CSS v4 uses the Turbopack loader recommended by the installed Next.js release. Tailwind utilities use the existing colour and layout tokens. Shared component styles and the project’s global reset remain in use.
- The public pages read published data through the shared server services. Roadmap details support expandable weeks, direct week links and public resources. Cohorts display registration windows in East Africa Time and support filtering to open registration. Catalogue errors and empty states have distinct messages.
- The standalone and Docker preview apps serve the public pages. Use the preview profile to develop on port 3100 and the standalone app on port 3000 for production smoke tests. Three Chromium checks passed against the standalone app, covering 360px navigation, axe, published fixtures, linked weeks, and hidden draft records. Lint, type checks, the Docker build, 17 unit tests, 43 PostgreSQL integration tests, and 13 HTTP checks also passed. The former gallery route returned 404 in both local modes.

## Decisions to confirm

- Approve exact public brand assets/copy and actual privacy notice; use no demo-only artwork or claims.
- Check current repo router and backend implementation, including actual DTO fields, existing UI toolkit, permissions, safe capability flags, enrollment and revision behavior.
- Confirm any optional public Program/Community/Resources/Partners editorial content; MVP doesn't expose private resources or partner records.
- Confirm real evaluator, upload scanning, supported files and email flow before enabling relevant routes.
- If a backend contract needs changes (e.g. dashboard aggregates, review history, feature-state fields), record a separate decision and update backend spec first, rather than adding unsupported client requests.
