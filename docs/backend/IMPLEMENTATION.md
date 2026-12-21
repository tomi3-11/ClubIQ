# ClubIQ implementation log

This is the handoff document for coding agents and maintainers. Record actual implementation details here after each task. Do not mark a phase complete just because its spec exists.

| Phase | Status | Commit / PR | Migrations | Tests | Notes / blockers |
|---|---|---|---|---|---|
| 01 Foundation | Implemented and verified locally | `neil/overhaul/base` | `0000_foundation` | 11 unit, 7 PostgreSQL integration, 3 HTTP, 1 runtime-config smoke check | Vercel and Neon staging verification pending |
| 02 Identity/members | Implemented and verified locally | `neil/overhaul/base` | `0001_identity`, `0002_members` | 15 unit, 14 PostgreSQL integration, 7 HTTP, standalone Docker build | Live provider smoke tests pending |
| 03 Admissions | Implemented and verified locally | `neil/overhaul/base` | `0003_admissions` | 15 unit, 20 PostgreSQL integration, 8 HTTP, standalone Docker build | Live Resend delivery and approved privacy notice pending |
| 04 Roadmaps/sessions | Implemented and verified locally | `neil/overhaul/base` | `0004_curriculum` | 15 unit, 24 PostgreSQL integration, 9 HTTP, standalone Docker build | CDN tuning pending staging |
| 05 Reports/files | Implemented and verified locally | `neil/overhaul/base` | `0005_reporting` | 15 unit, 29 PostgreSQL integration, 10 HTTP, standalone Docker build | Private Blob and approved scanner still need staging verification |
| 06 Assignments | Implemented and verified locally | `neil/overhaul/base` | `0006_assignments` | 15 unit, 34 PostgreSQL integration, 11 HTTP, standalone Docker build | CODE uses the gated Phase 07 evaluator |
| 07 Evaluation | Implemented and verified with mocked provider | `neil/overhaul/base` | `0007_evaluation` | 15 unit, 39 PostgreSQL integration, 12 HTTP, standalone Docker build | Managed evaluator, real isolation tests, and runtime calibration pending |
| 08 Partners/contracts | Implemented and verified locally | `neil/overhaul/base` | `0008_partnerships` | 15 unit, 42 PostgreSQL integration, 13 HTTP, standalone Docker build | Live private PDF uploads depend on the approved scanner and staging Blob |
| 09 Release | Local release checks passed | `neil/overhaul/base` | — | 17 unit, 43 PostgreSQL integration, 13 HTTP, standalone Docker build, runtime configuration smoke, restore drill, secret scan | Hosted staging, provider checks and launch sign-off pending |

## Latest handoff

- Phase 01a–01c. The root Next.js App Router app uses Node.js 24, npm and a strict TypeScript configuration. The [local guide](LOCAL.md) covers Docker startup, tests and staging setup.
- `drizzle/0000_foundation.sql` creates `audit_events`, `idempotency_records`, `rate_limit_windows` and `outbox_jobs`. The migration ran on PostgreSQL 17 in the Compose stack and on fresh disposable test databases. Concurrent and subsequent migration runs succeeded.
- `GET /api/v1/health` returns minimal public liveness. `POST /api/v1/internal/jobs/drain` requires the scheduler bearer secret and drains a bounded batch of registered work. Phase 02 owns the first application handlers, the audit listing route and the audit actor foreign key.
- Shared services provide response envelopes, validation, same-origin checks, policy readers, transactional audit and idempotency, persistent rate limits, and leased outbox dispatch. Policy readers deny access by default and need the current identity, membership and cohort repositories before use by product routes.
- `npm ci`, `npm run lint`, `npm run typecheck`, `npm run db:check`, `npm run db:generate` and `npm run build` passed. The generator found no schema drift and `npm audit` reported zero known vulnerabilities. `npm test` passed 11 tests, `npm run test:integration` passed 7 against PostgreSQL 17, and `npm run test:api` passed 3 against the standalone Docker app. A separate container without runtime configuration returned public liveness and failed closed on the protected route.
- Staging verification needs a Vercel project and canonical `APP_URL` and a fresh Neon staging database with pooled runtime and direct schema setup URLs. Testing the jobs endpoint also requires a generated `CRON_SECRET` or `JOBS_SECRET`. The GitHub workflow is checked in and its commands passed locally. A hosted workflow run, fresh Neon schema setup and Vercel schedule invocation are pending.
- Phase 02a. Auth.js uses the Drizzle adapter and database sessions. Mocked provider callbacks cover Google OIDC, GitHub’s verified primary email, one-use Resend links, and disabled OAuth linking. The schema now references users from audit events.
- Phase 02b. Live routes cover own profile, member directory, role and status mutations, invitations, and audit listing. PostgreSQL serializes leadership transitions and revokes suspended or removed members’ sessions. The first-leader CLI accepts the UUID of an already verified identity.
- Phase 02c. Resend uses shared UTC budgets with a reserved sign-in allowance. Invitation jobs encrypt the token in the delivery record, retry with a stable provider key, and record messages that need reconciliation. The app sends auth links synchronously with rate limits. Live Google, GitHub and Resend credentials still need staging smoke tests. Invite URLs target the paused `/invite/accept` frontend path.

- Phase 03a. `0003_admissions` adds semesters, cohorts, applications and enrolments. Public cohort endpoints expose registration status from the database clock and hide draft and archived cohorts. Leaders manage lifecycle, dates and capacity with version checks.
- Phase 03b. Verified users can submit, revise and withdraw their own applications with explicit consent. Leaders have separate review projections. Submissions and decisions support `Idempotency-Key`.
- Phase 03c. Approval serializes user and cohort writes, preserves existing leadership, grants membership and enrolment, and queues one decision email in the same transaction. Session revocation and membership status changes now affect cohort policy reads. Removal withdraws active enrolments and completion preserves read-only history.
- Local integration tests exercise concurrent admission at capacity, idempotency, consent, cross-user requests, enrolment access changes and retry after a mocked Resend failure. Set the approved `PRIVACY_NOTICE_VERSION` before hosted acceptance testing.

- Phase 04a. `0004_curriculum` seeds the LeetCode and App Factory tracks. Leaders can create more tracks, edit draft roadmaps, and publish immutable curriculum revisions. Public list and detail read the current published revision. Descriptions are plain text and resource links are validated HTTPS URLs.
- Phase 04b–04c. Cohorts pin a published revision by track. Sessions can be supplied as an explicit schedule when pinning or added individually. Composite foreign keys verify the cohort roadmap, pinned revision, week and optional template. Leader edits and status changes are audited. Only eligible cohort members see published sessions.
- Phase 04 public projections use fresh database reads. Unpublishing takes effect on the next read. Shared caching and Nairobi latency measurements remain staging work.

- Phase 05a. Versioned file metadata binds upload grants to reports. The Vercel SDK verifies callbacks, and workers quarantine, validate, scan, and expire unattached objects. Tests use an in-memory storage adapter and controlled scanner verdicts. Downloads stream through a resource-authorized route.
- Phase 05b–05d. Session and general reports use immutable published revisions, role-aware projections, validated rich text, and revision-bound attachments. PDF and Markdown exports are bounded, including the optional attendance totals. Attendance updates verify the roster, use version checks, and retain the audit history.
- Uploads default to disabled. Staging needs a private Blob store, an approved isolated scanner, and real callback, quarantine, and download checks before enabling uploads.

- Phase 06a. `0006_assignments` binds assignments to actual cohort sessions. Leader publication freezes a revision and checks the release schedule. Students see only released assignments on published sessions. CODE publication remains gated until the evaluator is configured.
- Phase 06b–06c. Students own their private attempts, attach scanned PDFs allocated to that draft, and finalize once per idempotency key. Later revisions require explicit draft refresh. Leader reviews preserve immutable grading events, and progress reports expose applicable work and actual results.

- Phase 07a–07c. Revision test cases freeze with publication. Practice runs use samples or custom stdin, and finalized work queues the complete suite with an immutable source snapshot. Leased workers dispatch cases and poll the existing provider token. Owner refresh can advance a bounded batch for that evaluation.
- Phase 07 scoring separates system errors from student verdicts. Late results and repeated finalization preserve attempt counts. Provider timeouts during dispatch fail without submitting duplicate work. A leader can explicitly retry a failed final evaluation. Hidden inputs, outputs and tokens stay out of product DTOs.
- The Judge0-compatible adapter is gated on environment configuration and verified isolation. CI uses a mocked transport. The approved provider, credentials, language IDs, actual limits and scheduler cadence still need staging validation.

- Phase 08. `0008_partnerships` adds the leader-only partner and contract registry with paginated search, Nairobi expiry flags, version checks and archive. Documents are immutable scanned PDF versions bound to a single contract. Recent email-link proof is required to reclassify or archive contracts. Reads, changes and downloads record redacted audit events.

- Phase 09. The CI workflow checks migration drift and scans tracked source. The manual migration workflow targets a reviewed GitHub environment and uses its direct database credential. Operational cleanup removes expired session, verification, idempotency and rate-limit records in bounded batches.
- Public roadmap caching is opt-in on Vercel, with tag purges after mutations and a 30-second expiry fallback. Request and drain logs can be enabled without capturing bodies, cookies or query parameters. Verify these settings, provider quotas, and backup recovery on the chosen staging project.
- The local release checks passed lint, type checking, migration consistency, 17 unit tests, 43 PostgreSQL integration tests, and 13 standalone HTTP tests. The runtime configuration smoke check confirmed that liveness stays available and missing configuration produces a redacted 503 for protected routes. Gitleaks found no credentials in tracked release source and npm reported zero known vulnerabilities. A disposable local PostgreSQL dump restored all nine migrations, the seeded tracks and a fixture identity in 3.6 seconds.

## Decision log

Keep concise entries for deviations from the specification, with date, reason and effect on later phases. Update the owning spec if the contract changes. Do not copy whole source files or test output here.

- 2026-12-21. The specs live at `docs/backend/`. The root Next.js app can be hosted natively on Vercel. Its separate Compose project provides local PostgreSQL, a standalone app container and a one-shot migration container alongside the legacy development stack.
- 2026-12-21. The initial migration stores the nullable audit actor as a UUID and indexes it. Phase 02 will attach the foreign key when the Auth.js identity table exists.
- 2026-12-21. The jobs endpoint accepts either Vercel's `CRON_SECRET` or a standalone `JOBS_SECRET`. Scheduling cadence is a staging decision once handlers are registered and recovery requirements can be measured.
- 2026-12-21. The overhaul branch contains the monolith and its tooling. The new deployment starts with an empty database and creates all user and club records from scratch.

- 2026-12-21. OAuth sign-in establishes a database session. A newly verified Resend link supplies the recent proof for sensitive operations. Explicit OAuth account linking is excluded from V1. An existing user can authenticate with the original provider or a verified link to the address on the account.

## Pending decisions before production

- Confirm USIU institutional email domains, registration fields and notice/retention policy.
- Confirm Vercel plan/team eligibility, supported region and scheduling/queue strategy.
- Choose approved file scanning strategy and storage quotas.
- Choose a maintained Judge0-compatible provider; verify languages, sandbox controls, concurrency, per-run cost and latency; production evaluation disabled until validated.
- Agree on access to completed cohort history and proposed passwordless login method.
