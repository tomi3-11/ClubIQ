# ClubIQ frontend implementation handoff

Use one implementation task per phase/work package. Keep this concise and update after each verified change; actual backend and source are authoritative.

| Phase | Status | Commit/PR | Routes implemented | Test results / blockers |
|---|---|---|---|---|
| F01 Design system | Implemented and verified locally | `neil/overhaul/base` | `/design-system` in development | 14 Chromium checks passed, including axe scans at 360px and 1440px |
| F02 Shell/routing | Pending backend dependencies | — | — | Needs backend 02 identity and 03 admissions |
| F03 Public/admissions | Not started | — | — | — |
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
- `/design-system` is a development gallery with illustrative fixture data. Run `docker compose -f compose.overhaul.yaml --profile preview up --build --wait` or `npm run dev -- --port 3100`, then visit `http://localhost:3100/design-system`. A development-only page extension keeps the route and fixtures out of the production bundle.
- `/` serves a small ClubIQ landing page with a working API health link during development of the product. The data-driven public homepage is part of F03.
- `npm run lint`, `npm run typecheck`, `npm test` (11), `npm run test:integration` (7), `npm run test:ui` (14), and `npm run test:api` (4) passed. Docker Compose built the production image, ran the schema step, and started a healthy app. The production gallery request returned 404. The Chromium run used the matching browser release and isolated shared libraries on this host. `npx playwright install --with-deps chromium` prepares a standard Linux installation.
- Browser checks covered 360, 390, 768, 1024 and 1440px widths, enlarged text, reduced motion, visible focus on light and forest surfaces, validation errors, file states, keyboard navigation and focus restoration. Axe scans passed for the gallery and open dialog at phone and desktop widths. Desktop and phone screenshots were reviewed locally.
- F02 needs the identity and admissions backend phases. F03 also needs published roadmap and cohort read APIs from backend 04. Public brand assets and approved copy are pending.

## Decisions to confirm

- Approve exact public brand assets/copy and actual privacy notice; use no demo-only artwork or claims.
- Check current repo router and backend implementation, including actual DTO fields, existing UI toolkit, permissions, safe capability flags, enrollment and revision behavior.
- Confirm any optional public Program/Community/Resources/Partners editorial content; MVP doesn't expose private resources or partner records.
- Confirm real evaluator, upload scanning, supported files and email flow before enabling relevant routes.
- If a backend contract needs changes (e.g. dashboard aggregates, review history, feature-state fields), record a separate decision and update backend spec first, rather than adding unsupported client requests.
