# F09 — Leadership assignment authoring, tests and review

**Depends on:** F05/F07, backend 06–07.  
**Work packages:** F09a assignment list/editor; F09b hidden test management/publish; F09c submission review and progress.

## Routes

| Page | Route | API (relative /api/v1) |
|---|---|---|
| Assignments library | /admin/assignments?cohort=[id] | GET /cohorts/:id/assignments (leader DTO) |
| Create assignment | /admin/sessions/[sessionId]/assignments/new | POST /admin/sessions/:id/assignments |
| Assignment overview | /admin/assignments/[assignmentId] | GET /assignments/:id; PATCH /admin/assignments/:id; GET /admin/assignments/:id/revisions; POST /draft, /transition |
| Assignment revision editor | /admin/assignments/[assignmentId]/revisions/[revisionId] | GET/PATCH /admin/assignment-revisions/:id; POST /publish |
| Tests | /admin/assignments/[assignmentId]/revisions/[revisionId]/tests | GET/PUT /admin/assignment-revisions/:id/test-cases |
| Submission queue | /admin/assignments/[assignmentId]/submissions | GET /assignments/:id/submissions (L, filter user/status) |
| Review submission | /admin/submissions/[submissionId] | GET /submissions/:id, /submissions/:id/evaluations, /evaluations/:id; POST /admin/submissions/:id/review, /retry-evaluation |
| Cohort progress | /admin/cohorts/[cohortId]/progress | GET /admin/cohorts/:id/progress |

L only; selected cohort for assignment lists; no unimplemented global assignment/submission feed. Session context and links preserve actual ID. Student routes separate.

## Library and assignment overview

Header "Assignments" plus new assignment action opens session selection (cohort/track/week/session backed by actual schedule). Table title, track/week, session, kind, due, DRAFT/PUBLISHED/CLOSED/ARCHIVED, number of attempts/submissions only if actual summary supplied, row Open. Filters track/week/session/status. Overview header with assignment title and state, linked session, schedule, allowed late policy, max attempts; revisions tab, submissions link; publish/schedule/reopen/close/archive as actual lifecycle permits. Explain closed/archived preserves history and blocks new work. Use explicit confirmation and version. Don't silently modify published instructions after final attempts.

## Authoring

New assignment: session preselected, title, dueAt nullable, allowLate and maxAttempts nullable. Draft revision sections:
- **Instructions:** rich-text field (validated schema consistent with backend; no unsanitized HTML), kind CODE / REPORT / PROJECT, maxScore positive, deliverables checkboxes allowed by kind, rubric structured fields if supported.
- **Code setup (CODE):** allowed language multi-select javascript/python/cpp; language-specific starter source using Monaco/textarea, bounded bytes. Public example preview derived from SAMPLE cases, not conflicting independent example if backend derives. No custom commands or language IDs.
- **Written/project:** text/PDF/repository deliverables supported by backend; do not accept arbitrary zip/source repository execution. Manual rubric/feedback.
- **Schedule:** release and due dates EAT with clear nullable no deadline, allowLate, maxAttempts (optional no cap; still backend rate limits). Schedule updates separate from immutable revision.
- **Review & publish:** preview student-facing assignment exactly from safe DTO projection, hidden tests excluded; summarize required deliverables, deadline, count of tests only from authorized management screen, max score. CODE publish unavailable until real evaluation configured; no simulated passing.

Use two-column form with section nav on wide screens, vertical sections on mobile; Save draft, version conflict resolution; revision list and immutable previous versions. New draft clone from parent; after first final submission substantive new revision publication denied — prompt create a new assignment instead. Prior draft student revision mismatch communicated. Never overwrite historical submissions or scoring.

## Hidden test editor

On dedicated L-only test management route, header assignment/revision and state. Table list/accordion each case title/label, SAMPLE or HIDDEN, position and weight. Form input (stdin), expected output, weight positive, optional label; code-style multiline text with byte limits <=16KiB and count <=20. Add/delete/reorder with buttons/accessible up/down; one sample and one hidden minimum for CODE. Distinguish SAMPLE visible to student, HIDDEN server only; visual lock icon + text. Display actual total weight and per-case weight share, not arbitrary score. Save PUT full cases + version only on draft; published immutable; show server validation/cloned revision behavior. No test-suite editor on generic submission page and no hidden values ever forwarded to preview/member, analytics, screenshot fixtures or browser storage. Leaders may access only via audited route. No ad hoc "Run hidden tests as student" endpoint.

## Submission queue and review

Assignment queue table: student display name/id if allowed, attempt number, submittedAt, late flag, status, final score/max if real, Review/View. Status/user filter, cursor pagination; no peer leaderboard. Drafts if backend returns are distinctly Draft (not gradable). No generic global counts from partial page. 
Detail layout: left submission content readonly (source syntax with accessible text, written response, authorized PDF links, repo URL safe external, required deliverables, attempt/revision metadata); right panel rubric, actual final score/max, feedback and history metadata only if response returns it. On mobile content/review tabs; do not load student source in private analytics. Code evaluation safe aggregates, sample verdicts, timings when supplied; no hidden stdout or tests and no provider token. 
- REPORT/PROJECT REVIEW_PENDING: enter score 0..maxScore, feedback, Save review POST version. Display rubric/context; success GRADED from real response. No arbitrary generated feedback in V1.
- CODE GRADED: show actual automated score. Leader may override only through authorized review with reason and audited history, confirmation clarifies automatic result retained. No edit of submitted solution. Already graded manual correction requires backend allowed override and reason.
- EVALUATING: read-only state, fetch GET /evaluations/:id and permitted POST refresh with bounded backoff. 
- EVALUATION_FAILED: system error explanation, saved immutable attempt, no zero grade, explicit Retry evaluation requires reason, version and idempotency -> 202 evaluating; doesn't consume student attempt. Student not impersonated. Other failures actual verdicts.
- Audited review history if backend exposes DTO; do not invent a review-history endpoint. Stale grade conflict -> refetch and compare; preserve input without blind retry. 
Progress admin page filter track/week, each student aggregate from /admin/cohorts/:id/progress, latest status and real best score/denominator where supplied; bounded paginated list. No public ranking, cross-cohort blend or guessed grade.

## Acceptance

- Leaders author both tracks and all assignment kinds, configure starter languages, deliverables and sample/hidden tests, preview safe student view and publish real eligible revisions.
- Immutable revised assignment restrictions, cutoff, current scope and unauthorized access upheld. No hidden test leakage from preview/result.
- Student attempts can be reviewed with valid scores/feedback, override reason and failure retry; true evaluator state and actual grade displayed, no fake runs or admin impersonation.
