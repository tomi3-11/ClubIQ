# Spring 2027 programme and landing page

The programme is available in the existing local ClubIQ app. The homepage uses the December 2026 implementation brief and the supplied App Factory programme records. [ClubIQ homepage](http://localhost:3000) · [Spring 2027 cohort](http://localhost:3000/register/spring-2027)

| Work package | Implementation and verification |
| --- | --- |
| Source review and import | The December technical proposal supplies Friday's 12 weeks. The interview readiness guide supplies Wednesday's ten weeks. The annual report supplies historical outcomes and engagements. The selected-teams list supplies project names and descriptions. The overview supplies the USIU-Africa context. A fresh local PostgreSQL import and a second run produced one semester, one cohort, two pinned public curricula, 22 published sessions, 24 published evidence or written assignments and one unpublished code exercise. |
| Landing page | The public layout uses self-hosted Space Grotesk. The homepage presents the two tracks, 2026 outcomes, learning approach, selected accelerator projects, industry exposure and the next intake. It uses the two approved illustrations, labeled as illustrations. The January intake CTA opens the actual cohort page. |
| Public roadmaps and cohort | Friday exposes three phase filters, the technical gate and the project idea review. Wednesday distinguishes guided and backup problems, core work and the optional challenge where specified. The public timetable reads published session dates in East Africa Time. It exposes dates and status, and omits private locations, session IDs and private records. Keyboard, links, desktop/mobile layout and eight axe checks passed. |
| Authenticated integration | In a disposable database, a leader opened the imported cohort and pins, linked a report and attendance to a scheduled session, and reviewed the assignment list. An enrolled member saw both pinned tracks, the scheduled session, saved attendance and the published report. A member outside the cohort received 404s on those private routes. The full suite passed 10 Playwright, 13 HTTP, 45 PostgreSQL integration and 17 unit tests. |

## Import

For a fresh local database, run the migrations and set up the test accounts before importing.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait
npm run demo:seed
npm run programme:import -- --local-test-leader
```

The importer uses a transaction and an audit receipt. An existing imported cohort is retained on repeat runs, including subsequent leader edits. A matching slug without the receipt stops the import. For another migrated loopback database, set `PROGRAMME_DATABASE_URL` explicitly and run `npm run programme:import -- --local <active-leader-uuid>`. The programme and its receipt were copied into the local Compose database, where the repeat import confirmed the cohort was already present. [Local test accounts](LOCAL-DEMO.md)

The cohort starts Friday, 15 January 2027. The Wednesday track starts 13 January, two days earlier. Friday studio runs 11:30 a.m.–1:30 p.m. EAT through 2 April. Wednesday DSA runs 9–10 p.m. EAT through 17 March. Migration `0009_spring_programme` adds optional roadmap phases and allows a published upcoming cohort to have no registration dates. Registration stays closed until an authorized leader adds and enables its window. The approved privacy notice and contact details are also pending. The code exercise remains a draft for evaluator review.

## Visual review

The before captures use the earlier landing page, the two example roadmaps and the earlier example intake. Spring 2027 did not exist before the import. The after captures were taken on the former demo stack at 1440px and 390px.

| Page | Desktop | Mobile |
| --- | --- | --- |
| Landing page | [Before](../../test-results/programme/before/home-desktop.png) · [After](../../test-results/programme/after/home-desktop.png) | [Before](../../test-results/programme/before/home-mobile.png) · [After](../../test-results/programme/after/home-mobile.png) |
| Friday roadmap | [Before](../../test-results/programme/before/friday-roadmap-desktop.png) · [After](../../test-results/programme/after/friday-roadmap-desktop.png) | [Before](../../test-results/programme/before/friday-roadmap-mobile.png) · [After](../../test-results/programme/after/friday-roadmap-mobile.png) |
| Wednesday roadmap | [Before](../../test-results/programme/before/wednesday-roadmap-desktop.png) · [After](../../test-results/programme/after/wednesday-roadmap-desktop.png) | [Before](../../test-results/programme/before/wednesday-roadmap-mobile.png) · [After](../../test-results/programme/after/wednesday-roadmap-mobile.png) |
| Upcoming cohort | [Before](../../test-results/programme/before/cohort-desktop.png) · [After](../../test-results/programme/after/cohort-desktop.png) | [Before](../../test-results/programme/before/cohort-mobile.png) · [After](../../test-results/programme/after/cohort-mobile.png) |
