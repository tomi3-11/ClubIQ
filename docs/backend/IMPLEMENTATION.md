# ClubIQ implementation log

This is the handoff document for coding agents and maintainers. Record actual implementation details here after each task. Do not mark a phase complete just because its spec exists.

| Phase | Status | Commit / PR | Migrations | Tests | Notes / blockers |
|---|---|---|---|---|---|
| 01 Foundation | Implemented and verified locally | `neil/overhaul/base` | `0000_foundation` | 11 unit, 7 PostgreSQL integration, 3 HTTP, 1 runtime-config smoke check | Vercel and Neon staging verification pending |
| 02 Identity/members | Not started | — | — | — | |
| 03 Admissions | Not started | — | — | — | |
| 04 Roadmaps/sessions | Not started | — | — | — | |
| 05 Reports/files | Not started | — | — | — | |
| 06 Assignments | Not started | — | — | — | |
| 07 Evaluation | Not started | — | — | — | |
| 08 Partners/contracts | Not started | — | — | — | |
| 09 Release | Not started | — | — | — | |

## Latest handoff

- Phase 01a–01c. The root Next.js App Router app uses Node.js 24, npm and a strict TypeScript configuration. The [local guide](LOCAL.md) covers Docker startup, tests and staging setup.
- `drizzle/0000_foundation.sql` creates `audit_events`, `idempotency_records`, `rate_limit_windows` and `outbox_jobs`. The migration ran on PostgreSQL 17 in the Compose stack and on fresh disposable test databases. Concurrent and subsequent migration runs succeeded.
- `GET /api/v1/health` returns minimal public liveness. `POST /api/v1/internal/jobs/drain` requires the scheduler bearer secret and drains a bounded batch of registered work. Phase 02 owns the first application handlers, the audit listing route and the audit actor foreign key.
- Shared services provide response envelopes, validation, same-origin checks, policy readers, transactional audit and idempotency, persistent rate limits, and leased outbox dispatch. Policy readers deny access by default and need the current identity, membership and cohort repositories before use by product routes.
- `npm ci`, `npm run lint`, `npm run typecheck`, `npm run db:check`, `npm run db:generate` and `npm run build` passed. The generator found no schema drift and `npm audit` reported zero known vulnerabilities. `npm test` passed 11 tests, `npm run test:integration` passed 7 against PostgreSQL 17, and `npm run test:api` passed 3 against the standalone Docker app. A separate container without runtime configuration returned public liveness and failed closed on the protected route.
- Staging verification needs a Vercel project and canonical `APP_URL`, a Neon staging database with pooled runtime and direct migration URLs, and a generated `CRON_SECRET` or `JOBS_SECRET`. The GitHub workflow is checked in and its commands passed locally. A hosted workflow run, Vercel schedule invocation and legacy-data migration rehearsal are pending.
- Phase 02a adds Auth.js, verified personal-email identity, Google/GitHub OAuth and Resend sign-in. Phase 02 should review the Clerk identities and legacy data mapping before any production cutover.

## Decision log

Keep concise entries for deviations from the specification, with date, reason and effect on later phases. Update the owning spec if the contract changes. Do not copy whole source files or test output here.

- 2026-12-21. The specs live at `docs/backend/`. The root Next.js app can be hosted natively on Vercel. Its separate Compose project provides local PostgreSQL, a standalone app container and a one-shot migration container alongside the legacy development stack.
- 2026-12-21. The initial migration stores the nullable audit actor as a UUID and indexes it. Phase 02 will attach the foreign key when the Auth.js identity table exists.
- 2026-12-21. The jobs endpoint accepts either Vercel's `CRON_SECRET` or a standalone `JOBS_SECRET`. Scheduling cadence is a staging decision once handlers are registered and recovery requirements can be measured.
- 2026-12-21. The overhaul branch now contains the monolith and its tooling. Use `main` as the reference for the legacy Flask, Clerk, and Next.js implementation when planning the data migration.

## Pending decisions before production

- Confirm USIU institutional email domains, registration fields and notice/retention policy.
- Confirm Vercel plan/team eligibility, supported region and scheduling/queue strategy.
- Choose approved file scanning strategy and storage quotas.
- Choose a maintained Judge0-compatible provider; verify languages, sandbox controls, concurrency, per-run cost and latency; production evaluation disabled until validated.
- Review existing ClubIQ repository/data migration compatibility; confirm actual dependency versions.
- Agree on access to completed cohort history and proposed passwordless login method.
