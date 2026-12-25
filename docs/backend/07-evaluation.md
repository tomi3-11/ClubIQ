# Phase 07 — Automated code evaluation

> **Current behaviour** — ClubIQ uses [manual code review](06-assignments.md) only. This document describes the dormant execution integration. Evaluation jobs are disabled. Run, refresh and retry return HTTP 503 for authorized requests, even with provider credentials. Prior results remain readable. Samples are optional for publication.

**Depends on:** 06. Read 01 job contract and 09 deployment gates.  
**Owns:** test suites, run requests, provider adapter, execution results and grading.  
**Work packages:** 07a test suites/adapter; 07b asynchronous runs and reconciliation; 07c scoring and failure/security tests.

## Isolation and execution contract

ClubIQ orchestrates; a dedicated external Judge0-compatible execution service compiles/runs untrusted student programs in restricted sandboxes. Use a maintained managed service initially; exact vendor/account, supported languages, limits and pricing require a deployment decision. No direct student access to provider API or public shared demo as a production dependency. No eval(), child_process, local Docker execution or shell invocation on Vercel.

V1 problems accept full executable solutions reading stdin and writing stdout. Examples are public and grading uses deterministic inputs and expected outputs. Support JavaScript, Python and C++ initially subject to verified runtime versions. Each runtime key maps server-side to a provider language ID/version. Only the adapter calls provider; no client control of callbacks, URLs, compiler flags, resource constraints or filesystem.

Require provider-enforced time, memory, process, output and file size limits, fresh isolated environment per test, disabled outbound network and no host mounts/secrets. Choose initial ceilings 2 CPU seconds, 5 seconds wall clock, 256 MiB, 64 KiB output per case and max 20 tests per suite; language-specific adjustments only within measured safety/cost ceilings. Reject provider configurations that cannot enforce these controls. Never send personal identity, private reports, auth tokens or database credentials to evaluator; only required code, input and execution options.

## Data

| Table | Fields beyond shared columns |
|---|---|
| evaluation_test_cases | assignment_revision_id FK, position, visibility SAMPLE / HIDDEN, input_text, expected_output, weight positive integer, label nullable; unique (revision_id,position) |
| evaluations | id, assignment_revision_id FK, submission_id nullable FK, user_id FK, kind PRACTICE / FINAL, language, source_snapshot, custom_input nullable, state QUEUED / RUNNING / COMPLETED / FAILED / CANCELLED, result_score nullable, started_at nullable, completed_at nullable, failure_code nullable, retry_of_id nullable |
| evaluation_case_runs | evaluation_id FK, test_case_id nullable FK (null custom input), position, provider_token nullable unique, state PENDING / DISPATCHING / SUBMITTED / PASSED / WRONG_ANSWER / COMPILE_ERROR / RUNTIME_ERROR / TIME_LIMIT / MEMORY_LIMIT / OUTPUT_LIMIT / SYSTEM_ERROR, stdout nullable, safe_stderr nullable, cpu_ms nullable, memory_kib nullable, dispatch_started_at nullable, completed_at nullable |

Unique (evaluation_id, position). One nonterminal FINAL evaluation per submission (partial unique constraint). Each explicit admin retry linked to prior failed evaluation; original run remains immutable. Source snapshot fixed at request time; final snapshot equals finalized submission code. Avoid persisting raw hidden stdout/stderr; capture only safe verdict/metrics or discard. Hidden inputs and expected output live server-only and protected from member queries; restrict test-management APIs to leaders.

Sample and hidden case inputs/outputs <= 16 KiB each. Starter/public examples derived from SAMPLE cases when publishing, not duplicated divergent expected results. Each graded CODE revision needs >=1 sample and >=1 hidden test with a positive total weight. Freeze test cases on revision publication; clone into new draft with assignment revision. Sample tests may contribute to final score (all configured weighted tests run); custom practice mode never affects grades.

## Request and grading flow

1. PRACTICE: student requests sample execution from own draft (optional unsaved source override or custom stdin; bound it identically to saved source). Confirm published CODE assignment, active enrolment, allowed language and open work. Create immutable evaluation + case rows + outbox job(s) transactionally; return 202 ID. Practice does not count as final submission.
2. FINAL: Phase 06 finalize transaction writes immutable submission, sets EVALUATING, creates FINAL evaluation and case rows with frozen test suite, inserts dispatch outbox rows. Return 202. Never hold request open waiting for compiler execution.
3. After commit, dispatch a bounded batch promptly (best effort) while leaving durable jobs for recovery; adapter calls Judge0 asynchronous submission (return provider token, not wait=true). Persist token; move case to SUBMITTED, evaluation RUNNING. Limit concurrent dispatch and provider timeouts. Do not hold DB locks through HTTP calls.
4. Poll provider status by token with bounded exponential backoff. A scheduler or queue consumer drives jobs; explicit owner-scoped POST refresh also advances due jobs within rate limits (GET results remains read-only). This supports interactive results during a session without relying on a coarse free-tier schedule. Callbacks optional later only if cryptographically authenticated or treated as untrusted hints followed by provider status lookup. MVP uses polling.
5. Normalize verdicts; compare stdout to expected using documented exact string comparison after CRLF->LF normalization and trimming trailing whitespace at line ends/final trailing newlines. Preserve leading spaces and internal whitespace. A failed compile/runtime/limit is a failed case, not provider outage. Provider/internal error never becomes WRONG_ANSWER or a student score of zero.
6. All FINAL cases terminal, no SYSTEM_ERROR: score = round(max_score * sum(weight of PASSED cases) / sum(all case weights)); transaction updates evaluation COMPLETED, result score and submission GRADED, retains grade history and audit. Show safe public sample details, aggregate hidden passed/total and general failure classes only; do not disclose hidden inputs, expected/actual output, stderr or case-specific diagnostics. If any system error or ambiguous dispatch cannot resolve, evaluation FAILED and submission EVALUATION_FAILED with retryable/system message, no grade; leader can retry same immutable submission without consuming a new student attempt.
7. PRACTICE results show own sample/custom stdout/stderr (bounded and escaped), verdicts and timing, no grade. Hidden cases never run in practice.

## Reliability and cost controls

Provider adapter: `submitCase(job): token`, `getCase(token): normalized result`, optional cancel if supported. Vendor base URL and credentials server-configured; tests use deterministic fake adapter only in test/dev. Provider timeouts initially 5s HTTP; polling delays 1, 2, 4, 8 seconds then bounded backoff; maximum active window 2 minutes from dispatch (configurable); longer provider queues produce a system-failure state after reconciliation. Implement a global DB-backed execution budget, per-user concurrency <=2 active evaluations, baseline practice limit 5 requests/10 min and final submit rate limit 3/10 min, independent of assignment attempt caps. Allow tuning for actual cohort sizes.

A provider HTTP timeout after submission may mean it accepted work without returning token. If vendor does not offer idempotency or lookup by client correlation ID, mark ambiguous dispatch SYSTEM_ERROR, do not blindly auto-create a duplicate paid run. Retries with a known token poll existing job. Only explicitly retry terminal failed evaluations, log cost impact; student cannot mutate final source during retries. Result aggregation uses row locks/conditional transitions; out-of-order events and repeated polling never double-grade; final scoring never overwrites leader manual override silently.

Operational objective: most normal practice runs surface results within 30 seconds in a live session after provider selection; benchmark at realistic load, not a guarantee. If execution capacity unavailable return queued/system state or 429/503 and explain retry. Never claim code passed if evaluator is unavailable.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET | /admin/assignment-revisions/:id/test-cases | L | All tests incl hidden expected outputs, audited access |
| PUT | /admin/assignment-revisions/:id/test-cases | L | version, cases [{visibility,input,expectedOutput,weight,label?}]; draft only |
| POST | /submissions/:id/runs | C-active-own | language, sourceOverride?, mode SAMPLE/CUSTOM, stdin? (custom only); 202 evaluation |
| GET | /evaluations/:id | C-own/L | Safe run state/results; L sees diagnostics without exposing tokens |
| POST | /evaluations/:id/refresh | C-active-own/L | Bounded check/dispatch due jobs for this evaluation only; 202/200 |
| GET | /submissions/:id/evaluations | C-own/L | All run metadata for own submission |
| POST | /admin/submissions/:id/retry-evaluation | L | version, reason, idempotency key; failed FINAL only, 202 |
| POST | /internal/jobs/drain | S | Shared scheduler/consumer endpoint, 01 bounded queue |

No GET mutation, client-provided test expectations, arbitrary execution endpoint, cross-user runs or leaderboard. All status requests re-evaluate current cohort access and ownership; leaders can inspect ALL students for review but cannot run as them. If a student's membership is revoked, no new interactive work; already-accepted final grading may finish internally and history remains leader-accessible.

## Acceptance criteria

- Practice and graded submissions return without blocking for evaluator and survive server restarts.
- Correct, wrong, compile error, runtime error, resource-limit and system error cases yield correct verdict/grade behaviour.
- Hidden test content cannot be retrieved via list/detail, logs, result DTOs or a deliberately echoing student solution.
- Frozen revisions, repeated finalize/refresh, retries, concurrent score aggregation and late provider events preserve correct attempt counts and scores.
- Cross-cohort/student run requests rejected, execution budgets and payload limits enforced, provider not reachable directly from browser.
- Provider isolation and real runtime limits verified in staging; only enable production CODE assignments after passing. No fake passes or system errors scored as wrong answers.
