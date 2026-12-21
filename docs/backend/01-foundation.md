# Phase 01 — Foundation and shared contracts

**Depends on:** none.  
**Owns:** infrastructure, conventions, database wiring, API envelope, shared policy interfaces, audit and background jobs.  
**Work packages:** 01a scaffold/build; 01b persistence/contracts; 01c tests.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js App Router, React, TypeScript strict mode, Node.js runtime |
| Deployment | One Vercel project; preview and production isolated |
| SQL | Managed PostgreSQL (default Neon), pooled runtime connection; direct migration connection |
| ORM | Drizzle ORM + Drizzle Kit; transaction-capable PostgreSQL driver such as node-postgres |
| Validation | Zod, common schemas for request and response DTOs |
| Authentication | Auth.js with Drizzle adapter, database sessions; Resend magic link, Google, GitHub |
| Email | Resend SDK via server-only email service; React Email templates optional |
| Storage | Private Vercel Blob via SDK; authenticated client upload where needed |
| Rich text / PDF | Tiptap-compatible JSON; PDF renderer such as @react-pdf/renderer; Markdown serializer |
| Programming editor | Monaco Editor (future UI only) |
| Code evaluation | External Judge0-compatible service via a narrow adapter |
| Tests | Vitest, real isolated Postgres integration tests, route-level HTTP tests; Playwright for later UI |
| Tooling | Existing package manager if present, otherwise pnpm; GitHub Actions CI, lint/typecheck, lockfile |

Pin supported stable versions via lockfile at implementation time. Avoid dependencies needed only for future modules until their phase. Use Node runtime for DB/crypto/PDF; avoid Edge for transactional persistence. No NestJS, FastAPI, Redis or separate persistent worker required for MVP.

## Project layout

Proposed paths; adapt to existing repo without changing domain boundaries.

```text
src/
  app/
    api/
      auth/[...nextauth]/route.ts
      v1/...
  server/
    db/
      index.ts
      schema/
    auth/
    policy/
    modules/
      members/
      admissions/
      roadmaps/
      reports/
      files/
      assignments/
      evaluations/
      partnerships/
    integrations/
      email/
      storage/
      evaluator/
    jobs/
    http/
  shared/
    contracts/
drizzle/                    # committed, forward migrations
scripts/                    # bootstrap/import/maintenance
tests/
  unit/
  integration/
  api/
docs/backend/
```

Route handlers authenticate, parse and validate inputs, call a service and serialize an explicit DTO. Domain services own authorization, state transitions and transactions; repositories own SQL. Pages/server components can call the same services directly, not loopback HTTP. Never bypass domain authorization from Server Actions. Server modules and secrets must not be imported by client code.

## Database conventions

- App-generated UUID primary keys; Auth.js may use its adapter-compatible identifiers. All app user references match actual Auth.js user ID type.
- UTC `timestamptz` for instants, ISO 8601 in JSON; Africa/Nairobi is the default display timezone; local dates stored as `date` where truly calendar-only.
- Mutable business records have `created_at`, `updated_at` and integer `version` (default 1). Immutable revisions/events have creation time. All FKs and junction keys indexed where applicable.
- Constraints: NOT NULL for required fields, unique slugs and junctions, enum/check constraints for state, valid date ranges and bounded scores. Nullability explicitly follows the domain specs; unspecified business fields required unless marked optional.
- Restrict destructive cascading deletes of academic and auditing history. Archive/remove/revoke instead. Expired temporary data may be purged under retention policy.
- Use real transactions for admission approval, last-leader safeguards, revision publishing and final submission. Lock or conditionally update rows and enforce uniqueness at DB level to handle concurrency. For membership/enrolment mutations, take the relevant user row lock before cohort locks (cohort IDs sorted when multiple), then application/enrolment rows; resolve IDs first and re-read state after locking. Leadership mutations acquire the last-leader lock before the user lock. Make all affected service methods follow the same order.
- `DATABASE_URL` pooled runtime DSN, `DATABASE_URL_UNPOOLED` migration DSN; keep distinct roles if possible. Never migrate during invocation or build. Separate dev/test/preview/prod data.
- Structured JSON for rich text and bounded metadata; normalize relations and queryable facts into relational tables. Do not put whole clubs, roadmaps or submission lists in one document.

## Access policy shared by all phases

Principals: `P` unauthenticated/public, `U` verified signed-in identity (may be applicant), `M` active club member, `C` active club member with eligible enrolment in the resource's cohort, `L` active club leader, `S` authenticated internal provider/scheduler. L includes M permissions and bypasses cohort view/edit restrictions for administrative duties, but student submissions on behalf of others are forbidden.

`C` is a resource condition, not a global role. An applicant is U only. Completed enrolments can read historical published cohort material and their own work; only active enrolments may create/edit/submit work. Revocation, suspension or withdrawal denies cohort access. Always check current DB membership and enrolment, not client claims or stale JWT role data.

Policy interfaces (logical signatures):
- `requireIdentity()` returns user ID and verified email; denies disabled identities.
- `requireMember()`, `requireLeader()`.
- `requireCohortAccess(cohortId, mode: 'read'|'participate'|'manage')`.
- `requireResourceAccess(resourceType, id, operation)` resolves actual owning cohort and visibility via DB.
- `assertOwnSubmission(userId, submissionId)`; leaders use review/read methods, not impersonation.

| Action | P | U | M | C | L |
|---|---|---|---|---|---|
| Published public roadmaps, open cohort details | Read | Read | Read | Read | Read |
| Apply to cohort / own application status | — | Own | Own | Own | Own + all review |
| Member directory (minimal identity) | — | — | Read | Read | Full management |
| Cohort-only sessions/reports/assignments | — | — | — | Read published | Manage/read all |
| Club-wide published internal reports | — | — | Read | Read | Manage |
| Code run / submissions | — | — | — | Own active enrolment | Review; own if eligible |
| Personal scores and attendance | — | — | — | Own | All |
| Private reports, exports, partner contracts, audit | — | — | — | — | Manage |
| Internal jobs/provider hooks | — | — | — | — | S only |

C/L may read only permitted report visibility; draft content is always leader-only. A valid authentication cookie is never proof of club membership.

## API contract

All product endpoints use `/api/v1`; Auth.js owns `/api/auth/*`. Routes in phase specs are paths relative to `/api/v1`; JSON body shapes list required fields unless marked optional. Path params are UUIDs unless explicitly slug. Return explicit allowlisted DTOs; never serialize entire ORM rows.

- Success: HTTP 200/201/202 `{"data": {...}, "meta": {...}}` (meta optional); lists `data: []`, `meta: {nextCursor: string|null}`. 204 has no body; file exports/downloads and auth callbacks use appropriate non-JSON responses.
- Errors: `{"error":{"code":"FORBIDDEN","message":"...","requestId":"...","fieldErrors":{}}}`. Field errors optional; no vendor internals, secrets, stack traces, hidden tests or private fields.
- 400 malformed, 401 unauthenticated, 403 authenticated but disallowed, 404 missing or inaccessible sensitive object, 409 conflict/state transition/duplicate/stale version, 413 oversized, 422 validation/business rule, 429 rate limit with Retry-After, 503 temporarily unavailable.
- Pagination: `limit` default 25/max 100 and opaque `cursor`; stable ordering with ID tiebreaker. Whitelist filter and sort fields per resource. Bound query length, page sizes and date windows.
- PATCH uses partial fields and expected `version`; stale versions -> 409. Explicit lifecycle actions use expected version where a stale decision matters. Disallow mass assignment of role, owner, score, status or publication state.
- POST application, approval, submission, evaluation and job operations use natural unique keys or `Idempotency-Key` (per actor+route+payload hash; repeated identical request returns prior result, changed payload -> 409). Reuse service-level idempotency in jobs. Reauthorize every replay; persist only the minimal result ID/status or safe DTO needed for replay, not tokens or full sensitive bodies.
- Cookie-authenticated writes require same-origin/CSRF checks; GET is non-mutating except documented provider callbacks. Private responses `Cache-Control: private, no-store`. Public snapshot GETs alone may cache, with invalidation on publish/unpublish.
- Rate limit costly and anonymous routes using persistent DB counters rather than process-local maps; keyed by actor and privacy-preserving IP hash where appropriate.

## Shared tables

| Table | Key fields |
|---|---|
| audit_events | id, actor_user_id nullable for system, action, resource_type, resource_id, request_id, safe_metadata JSON, created_at |
| idempotency_records | actor_key, route_key, key, request_hash, response_status, safe_response JSON, expires_at; unique (actor_key, route_key, key) |
| rate_limit_windows | bucket_key, window_start, count, expires_at; unique (bucket_key, window_start) |
| outbox_jobs | id, kind, dedupe_key unique, payload JSON (IDs only where possible), status, attempts, max_attempts, available_at, lease_until nullable, lease_token nullable, last_error_code nullable, created_at, updated_at |

Outbox states: PENDING, RUNNING, SUCCEEDED, FAILED (terminal). Claim atomically with bounded batches and expiring leases; acknowledge only the current lease token. Backoff with jitter; exhausted retries visible to leaders/ops. At-least-once execution: every consumer must be idempotent; never hold a SQL transaction while making vendor calls. Do not make correctness dependent on exact scheduler timing. Domain writes plus job creation and audit events occur in the same DB transaction. Record no raw email tokens, code, hidden tests, contract contents or sensitive PII in logs/audit metadata. Preserve audit history.

## Routes

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | /health | P | Minimal liveness, no provider/config details |
| GET | /admin/audit-events | L | Paginated action/resource/date filters; safe metadata |
| POST | /internal/jobs/drain | S | Bounded claim/dispatch; no arbitrary job payload from caller |

Audit route is enabled only after 02 policies exist. An authenticated schedule invokes the drain endpoint (see 09); later modules register known handlers. Unit tests may drive the service directly.

## Acceptance criteria

- Clean install, typecheck, lint, tests and production build pass.
- Fresh local PostgreSQL migrations apply in order; migration test re-runs safely.
- API validation/error helpers and policy interfaces are tested; unauthorized private endpoints do not leak object existence.
- Job claim, stale lease, failure retry and idempotency tests run against PostgreSQL; rate counters work across requests.
- Environment config fails closed for missing required production secrets without printing their values. No speculative schema for later phases.
