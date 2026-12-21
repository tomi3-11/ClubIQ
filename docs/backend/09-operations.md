# Phase 09 — Deployment, cross-cutting security and release

**Depends on:** apply throughout 01–08; final verification after all MVP modules.  
**Owns:** deployment strategy, configuration, maintenance, performance targets and launch gates.  
**Work packages:** 09a environment/CI; 09b integration/security; 09c migration and release.

## Deployment

One Vercel project for the application and API. Hosted SQL, private Blob store, Resend and evaluator are managed dependencies, not separately maintained ClubIQ backends. Choose supported Vercel runtime region colocated with SQL where possible; benchmark Europe regions from Nairobi and pick best measured combination. CDN-cache public route projections; keep private responses dynamic/no-store. Vercel and managed PostgreSQL can scale down/cold start; one deployment reduces topology/maintenance, not a latency guarantee. Use pooled DB connections and avoid serial DB calls/N+1 lists; keep transactions short.

Vercel limits vary by plan. Verify plan eligibility and team ownership before paying or relying on free quotas (club partnerships/contracts may affect eligibility). Dedicated App Factory project/team with at least two authorized maintainers as practical; provider keys managed by maintainers, no personal secrets in git. Developer work may occur on individual branches. Costs include database, Blob bytes/egress, email, function invocations, scheduled/queued jobs and code runs; single deployment does not mean zero cost.

## Background work without a separate backend

PostgreSQL outbox is source of truth. After domain commit (approval, final submission, practice run), attempt a short bounded immediate dispatch, or enqueue a wakeup through a supported Vercel durable queue. A managed schedule invokes authenticated /internal/jobs/drain to reconcile missed jobs, stuck leases, deferred emails and orphan uploads. Use platform-supported production schedules, authenticated private targets or constant-time secret check; don't expose generic caller-selected job actions.

For evaluation, Phase 07 explicitly permits a rate-limited owner POST refresh to advance due work during an interactive run; the scheduler is a recovery mechanism, not the only way to dispatch. Select an available reliable queue/schedule configuration that meets latency objectives and verify quota at deployment. Legacy Hobby cron may only run daily; newer Vercel Schedules availability, frequency, timing and quotas are plan-dependent. Do not promise instant retry or assume per-minute scheduling on a free plan. If timely recovery doesn't meet test targets, use supported managed queue or upgrade scheduling, not an always-running Node process. All jobs process bounded batches with retries and leases; persistent queue is never replaced with setTimeout or an unawaited promise.

## Environment and secrets

Names are app contracts; map provider-specific environment variables as required.

| Variable | Purpose |
|---|---|
| APP_URL, AUTH_SECRET, AUTH_URL if required | Canonical HTTPS base and Auth.js secret; safe redirect origins |
| DATABASE_URL, DATABASE_URL_UNPOOLED | Runtime pooled and migration-only PostgreSQL connections |
| AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET | Google OAuth |
| AUTH_GITHUB_ID, AUTH_GITHUB_SECRET | GitHub OAuth |
| RESEND_API_KEY, EMAIL_FROM | Resend sending key/domain sender |
| BLOCKED_EMAIL_DOMAINS | Comma-separated exact/suffix institutional domains, verified before launch |
| PRIVACY_NOTICE_VERSION | Current notice accepted by new applicants |
| EMAIL_DAILY_LIMIT, EMAIL_MONTHLY_LIMIT, EMAIL_AUTH_RESERVE | Configured quota guards |
| BLOB_READ_WRITE_TOKEN (only if needed) | Private Blob; prefer Vercel OIDC where supported |
| CRON_SECRET or JOBS_SECRET | Bearer authentication for `/api/v1/internal/jobs/drain`. Vercel path schedules send `CRON_SECRET`. Standalone callers use `JOBS_SECRET`. |
| EVALUATOR_BASE_URL, EVALUATOR_API_KEY | Allowlisted isolated provider; server-only |
| EVALUATOR_LANGUAGE_MAP | Validated server config with provider runtime IDs, no client overrides |
| EVALUATOR_ENABLED, FILE_UPLOADS_ENABLED | Production rollout gates default false until verified |
| Upload scanning configuration | Provider-specific secrets only after security/privacy approval |

Use .env.example with names and placeholders only; avoid NEXT_PUBLIC_ secrets. Split preview/prod database, Blob and provider credentials; avoid sending real emails or accepting production identities in arbitrary previews. No production cohort data seeded into developer DB; fixtures fictional. Production OAuth callback URLs fixed to /api/auth/callback/google and /api/auth/callback/github; register preview-specific domains only as needed. Verify Resend domain DNS and sender before login tests.

## Security and privacy controls

- Threat model: applicant bypassing approval, cross-cohort IDOR, privilege escalation, account linking abuse, CSRF, leaked private files/tests, arbitrary code execution, resource exhaustion, stale role/session, malicious upload and duplicate jobs. Treat these as release-blocking test classes.
- Validate all input server-side, parameterized SQL, safe rich-text rendering, strict CSP/configured allowed origins, safe links, HTTPS, no open redirects. Use Auth.js anti-CSRF and app-level same-origin checks for cookie writes. Request auth on every private endpoint, including signed upload/download grant issuance.
- Protect sensitive contract records, applicant PII, email and grading data in transit/at rest; provider access scoped least privilege. Never include private data in public cache or telemetry. Logs store request ID, safe action, status/latency, actor ID if authorized; audit critical admin changes. Redact tokens, auth URLs, hidden tests, code, consent text details and file contents.
- Use default-deny on missing policies, not just hidden UI navigation. Load active membership and resource cohort in policy. When serving files enforce current permissions before byte streaming or short signed URLs. Signed URL revocation is inherently delayed until expiry; prefer authenticated streaming for highly sensitive contracts.
- Keep data collection minimal. Publish a clear privacy notice, identify club data owner, retention/access request/deletion procedure and approved external processors. Confirm applicable Kenyan privacy obligations, hosting/data-transfer terms and university policy before launch; this spec is not a legal compliance determination.
- Proposed retention pending approval: rejected/withdrawn application personal details 180 days after decision; temporary upload grants/orphans 24–48 hr; idempotency/rate-limit operational records 24–72 hr; raw run outputs 30 days where not required for grading; accepted member academic history and finalized submissions retain per agreed club/academic policy; contracts/audit according to approved retention policy. Purge only authorized eligible records; preserve required audit/academic history using anonymization where appropriate. No permanent overcollection or arbitrary hard deletes.
- Backups: enable provider backup/PITR or scheduled encrypted export and test restore. Target daily backup/recoverability (RPO <=24h), restore drill target RTO <=4h; validate against selected plan and capacity. Include Blob metadata and durable file backups/retention, not DB alone. Keep restore credentials separate.
- Use cost guardrails: budget alerts where available; daily/monthly mail limits, evaluator execution limits (global + per user), cap storage per user/cohort, remove orphan uploads, monitor plan limits. If cap exceeded return safe 429/503, preserve committed admission/state. No silently failed notifications or fake evaluation success.

## CI and release workflow

- On PR: install frozen lockfile, lint, typecheck, unit tests, isolated PostgreSQL migration + integration tests, route tests, production build. Use mocked email/storage/evaluator adapters only for deterministic tests, not production.
- Staging: same deployment settings with test DB/keys; actual OAuth, Resend delivery, private Blob upload/scan and real evaluator smoke tests, test public caching and role changes.
- Deploy migrations as reviewed CI/release step with direct migration credential; use expand/contract schema changes and backups before destructive operations. No automatic unsafe schema push in prod, no concurrent migration races.
- Provision a fresh database for the overhaul. Apply the schema to the empty database during staging and production setup. Create identities, memberships and domain records through the new application, using the Phase 02 bootstrap process for the initial verified leader.
- Monitor API 4xx/5xx/p95, DB pool saturation, email quotas/bounces, evaluation latency/failure/cost, job backlog age and orphan file count. Alerts to maintainers. Define a rollback: prior app deployment compatible with current schema, turn off risky feature flags, recover DB only if necessary with tested backup.
- Performance targets proposed (verify with Nairobi tests): cached public roadmap p95 <500 ms; warm common authenticated GET p95 <700 ms; normal create/edit API p95 <1s excluding external processing; evaluation accepted promptly and most routine practice results <30s if provider supports it. Measure cold and warm paths separately, including database wake-up. Use paginated/filter indexes and no unbounded reports/data dumps.

## End-to-end acceptance matrix

| Scenario | Verification |
|---|---|
| Public visitor | Published roadmaps + cohort registration only; direct private API requests denied |
| Applicant | Personal email verification, submit application, view own pending decision; no access to coursework/member administration |
| Leader admission | Approve/reject, audit and email; exactly one enrolment under concurrent approvals; accepted user can sign in even if email unavailable |
| Member A vs Member B | No cross-user submissions/grades, emails, applications, private files or contract data |
| Cohort A vs B | No cross-cohort content leakage or arbitrary resource-ID manipulation |
| Former/suspended member | Existing session and stale link cannot grant new private access; completed enrolment read-only while active club member |
| Roadmap update | New public revision appears; previous cohort remains pinned, no unpublished content |
| Reports | Draft/publish/edit revisions; PDF/Markdown export and private attachment access checked |
| Assignments | LeetCode and Friday assignment, deadlines, reports/code drafts, immutable final attempt, manual grade and progress |
| Evaluation | Real sample and hidden evaluation, time/memory limit, async restart/retry, outage not failed student grade, hidden data never exposed |
| Leadership | Last leader safeguard; role/removal and admin routes audited |
| Partner contracts | Leader CRUD/private PDF versioning; regular member denied even by direct file ID |
| Deployment | Fresh database schema setup, backup restore drill, secrets scan, queue recovery and real provider smoke tests |

## Reference documentation (verified 21 December 2026)

These are implementation references, not promises that free-tier limits will remain unchanged.

- Vercel runtime: https://vercel.com/docs/functions/limitations
- Function region: https://vercel.com/docs/functions/configuring-functions/region
- Vercel plans/terms: https://vercel.com/docs/plans/hobby and https://vercel.com/legal/terms
- Scheduling: https://vercel.com/docs/schedules/limits and https://vercel.com/docs/cron-jobs/usage-and-pricing
- Durable queues (evaluate availability before choosing): https://vercel.com/docs/queues
- Blob security/private store: https://vercel.com/docs/vercel-blob/security and https://vercel.com/docs/vercel-blob/private-storage
- Neon + Drizzle pooled/direct connections: https://neon.com/docs/guides/drizzle
- Auth.js providers and email auth: https://authjs.dev/getting-started
- GitHub verified email endpoint: https://docs.github.com/en/rest/users/emails
- Resend pricing and API: https://resend.com/pricing and https://resend.com/features/email-api
- Judge0 async execution API: https://ce.judge0.com/

## Run the release checks

1. Run the existing backend checks against the standalone Docker app with isolated PostgreSQL. CI checks migration consistency, runs the PostgreSQL and HTTP suites, builds the production image, and scans the tracked release source. Use fresh fixtures for each environment.
2. Configure GitHub environments named `staging` and `production` with their own direct `DATABASE_URL_UNPOOLED` credential and required reviewers. Run `Apply ClubIQ backend migrations` against the reviewed release revision. The workflow applies changes to the selected database. Promote the corresponding Vercel build when the migration and hosted smoke checks pass.
3. In Vercel, enable `API_REQUEST_LOGGING` and monitor redacted `api_request` and `job_drain` events. Use the request group, status, duration, and request ID to track warm and cold API latency. Watch PostgreSQL pool usage, oldest due outbox job, terminal jobs, mail quota, evaluation failures, and private storage usage in the provider dashboards. Route alarms to the project maintainers.
4. Set `PUBLIC_ROADMAP_CDN_CACHE=true` in staging and compare repeated public list/detail requests using `x-vercel-cache`. Publish another revision, confirm both projections update, then unpublish and check that detail returns 404. Track archive and metadata changes also trigger purges. Cached responses expire in 30 seconds if a purge fails. Cohort registration endpoints evaluate the current database clock. [Vercel CDN cache](https://vercel.com/docs/caching/cdn-cache)
5. Configure an authenticated POST path schedule for the job drain once the plan and cadence are confirmed. The drain reconciles pending evaluations and removes bounded batches of expired sessions, sign-in links, rate windows and idempotency entries. Test the schedule from the staging environment and verify normal practice-run latency with the configured evaluator. [Vercel Schedules configuration](https://vercel.com/docs/schedules/configuration)
6. Verify a real login and mail message, signed Blob callback, authorized file download, and provider-side evaluation limits. Enable uploads and code evaluation only after those checks pass. Keep a prior schema-compatible application deployment available for rollback.

The local restore drill applied all nine migrations to a disposable PostgreSQL database, backed it up with `pg_dump`, and restored it into a second disposable database using `pg_restore`. It verified the migration ledger, seeded tracks and a fixture identity in 3.6 seconds. Repeat the drill with the chosen hosted backup mechanism and authorized private Blob backups before launch.
