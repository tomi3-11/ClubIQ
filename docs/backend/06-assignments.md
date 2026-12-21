# Phase 06 — Weekly assignments and submissions

**Depends on:** 04–05.  
**Owns:** assignment definitions and immutable revisions, published cohort work, student submissions and manual reviews.  
**Work packages:** 06a assignment publication; 06b draft/final submission; 06c review and student progress.

## Learning model

Assignments are attached to an actual cohort session, inheriting its week and track. Each roadmap week can have multiple assignments across LeetCode and App Factory sessions. Both tracks may have coding, written report or project assignments; do not hardcode Friday as manual-only.

Assignment kinds:
- CODE: instructions, starter source per allowed language, public examples; deterministic evaluator in 07.
- REPORT: written response and/or PDF upload.
- PROJECT: instructions, rubric and deliverables; repository URL, written response and/or PDF. Can include code evaluation if configured in a future revision; V1 project review manual.

A future Monaco editor gets starter text, supported languages, saves a code draft and calls run and submit APIs. There is no requirement for UI or execution in this phase. Report/project links are validated HTTPS references; do not automatically fetch repository contents or run them.

## Data

| Table | Fields beyond shared columns |
|---|---|
| assignments | session_id FK, title, lifecycle DRAFT / PUBLISHED / CLOSED / ARCHIVED, publish_at nullable, due_at nullable, allow_late boolean default false, max_attempts nullable, current_revision_id nullable FK |
| assignment_revisions | assignment_id FK, revision_number, state DRAFT / PUBLISHED, kind, title_snapshot, instructions_json, rubric_json nullable, allowed_languages JSON enum list, starter_sources JSON language->text, public_examples JSON, required_deliverables JSON (code/text/pdf/repository), max_score integer positive |
| submissions | assignment_id FK, assignment_revision_id FK, user_id FK, attempt_number positive, status DRAFT / SUBMITTED / EVALUATING / REVIEW_PENDING / GRADED / EVALUATION_FAILED, language nullable, source_code nullable, written_response nullable, repository_url nullable, submitted_at nullable, is_late boolean, final_score nullable, feedback nullable, graded_at nullable |
| submission_files | submission_id FK, file_id FK unique, attached_at |
| submission_reviews | submission_id FK, reviewer_user_id, score, feedback, created_at; immutable review events |

Unique (assignment_id,revision_number), one draft revision, unique (assignment_id,user_id,attempt_number), partial unique one DRAFT per (assignment_id,user_id). All user-provided fields bounded: source <= 64 KiB UTF-8, written response <= 32 KiB, rubric/instructions structured sanitized JSON. Starter source and examples bounded similarly. Final scores 0..max_score; enforce consistency in service transaction. Revision configuration describes which deliverables required, not arbitrary file types.

Initial allowed code language keys: `javascript`, `python`, `cpp`; 07 maps them to verified evaluator compiler versions. Add more explicitly; no client-supplied provider language ID or command-line flags. Student-facing assignment DTO has no hidden tests or provider details.

## Lifecycle

- Leaders create/edit draft assignment revisions for scheduled sessions. Assignment remains invisible until published (and session published). Publish validates deliverables, active cohort and release dates. For CODE in production, block publication until Phase 07 test suite/real evaluator configured.
- Published assignment instructions, rubric and max score are immutable per revision. Publish revised copy only if no final submissions exist; after first final submission, create a new assignment for substantive changes. Existing draft submissions pinned to prior revision must be explicitly refreshed before final submit if revision no longer current; never grade changed instructions silently.
- Due date and open/closed state are server enforced. Deadline equality counts as on-time; later submit denied unless allowLate, then marked late. Leaders may adjust schedule with audit, but do not rewrite past submission late flags. Close/archive blocks new drafts, runs and submits; preserves published material and historical results for eligible enrolments. Cancelled session blocks new work unless leader reschedules/restores session under explicit policy.
- Student must have active club membership and ACTIVE cohort enrolment to create/save/run/finalize a draft. Completed enrolment can read historic published assignments and own results only. Leaders do not bypass student ownership/participation to submit.
- Create/resume draft, save source or report text/repo link, attach READY files created for that draft. Finalization locks draft and assignment, rechecks deadline, release/status, current revision, deliverables and attempt cap; server stamps status and immutable payload. Attempts count finalized submissions, not drafts or sample runs. Repeated finalization is idempotent and cannot charge twice.
- REPORT/PROJECT -> REVIEW_PENDING for leader rubric review. CODE -> EVALUATING with automatic job atomically in 07. Until 07 ready, do not fake evaluations or accept graded CODE submissions. Student may create another draft after final submit subject to cap; prior attempts remain immutable.
- Leader records review score/feedback; append review event; update derived final_score/feedback and status GRADED in transaction. Manual score changes require explicit override reason and audit; retain original auto-eval details. No secret provider errors in feedback.
- Progress endpoint: by cohort/track/week, published work status not-started/draft/submitted/pending/graded, best graded score for each assignment and latest attempt status. Use published applicable assignments as denominator, expose counts not fabricated completion if no assignments.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET | /cohorts/:id/assignments | C/L | Filter track, week, session, status; published only for students |
| GET | /assignments/:id | C/L | Instructions, public examples, allowed languages, starter code, deadline, submission summary |
| POST | /admin/sessions/:id/assignments | L | title, dueAt?, allowLate, maxAttempts?, revision config; draft |
| PATCH | /admin/assignments/:id | L | Editable scheduling fields, version |
| GET | /admin/assignments/:id/revisions | L | List |
| GET/PATCH | /admin/assignment-revisions/:id | L | Full revision except evaluator tests separately / draft config, version |
| POST | /admin/assignments/:id/draft | L | Clone current published revision |
| POST | /admin/assignment-revisions/:id/publish | L | version; freeze revision, validate configuration |
| POST | /admin/assignments/:id/transition | L | target CLOSED / PUBLISHED (reopen released assignment) / ARCHIVED, version |
| POST | /assignments/:id/submissions | C-active (own) | Create/resume draft; optional selected language |
| GET | /assignments/:id/submissions | C-own/L | Own attempts, leader all filter user/status |
| GET/PATCH | /submissions/:id | C-own/L read; C-active-own write | Detail / draft fields + fileIds + version only |
| POST | /submissions/:id/finalize | C-active-own | version, idempotency key; 200/202 immutable submission |
| POST | /admin/submissions/:id/review | L | score, feedback, overrideReason?, version |
| GET | /me/progress | M | cohortId required, track?; cohort access + own progress |
| GET | /admin/cohorts/:id/progress | L | Student progress summary, paginated, filters track/week |

C-own means read requires eligible cohort access and ownership; no member seeing another student's code, report or marks. A leader who is also enrolled may submit as self, subject to same rules. Never return evaluator secrets or hidden case data even in generic leader submission DTO (separate test-management API in 07).

## Acceptance criteria

- Assignments appear for the correct track/week/cohort and only after assignment and session publication.
- A student's draft is private, can save and upload PDF report, and cannot be modified by another student or by a leader impersonating them.
- Finalization enforces release/deadline/attempt cap, attachment validation and revision match; concurrent retries yield one final attempt.
- Manual grading stores immutable review history, validates score, and student sees feedback and progress. Unauthorized grades and cross-cohort access fail.
- CODE configuration is protected from fake production grading before Phase 07. No untrusted code is run by Next.js.
