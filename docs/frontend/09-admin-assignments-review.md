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
| Review submission | /admin/submissions/[submissionId] | GET /submissions/:id, /submissions/:id/evaluations, /evaluations/:id; POST /admin/submissions/:id/review |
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
- **Review & publish:** preview student-facing assignment exactly from safe DTO projection, hidden tests excluded; summarize required deliverables, deadline, count of tests only from authorized management screen, max score. Code publication supports manual review without an execution provider.

Use two-column form with section nav on wide screens, vertical sections on mobile; Save draft, version conflict resolution; revision list and immutable previous versions. New draft clone from parent; after first final submission substantive new revision publication denied — prompt create a new assignment instead. Prior draft student revision mismatch communicated. Never overwrite historical submissions or scoring.

## Hidden test editor

On dedicated L-only test management route, header assignment/revision and state. Table list/accordion each case title/label, SAMPLE or HIDDEN, position and weight. Form input (stdin), expected output, weight positive, optional label; code-style multiline text with byte limits <=16KiB and count <=20. Add/delete/reorder with buttons/accessible up/down; test cases are optional and execution is disabled. Distinguish SAMPLE visible to student, HIDDEN server only; visual lock icon + text. Display actual total weight and per-case weight share, not arbitrary score. Save PUT full cases + version only on draft; published immutable; show server validation/cloned revision behavior. No test-suite editor on generic submission page and no hidden values ever forwarded to preview/member, analytics, screenshot fixtures or browser storage. Leaders may access only via audited route. No ad hoc "Run hidden tests as student" endpoint.

## Submission queue and review

Assignment queue table: student display name/id if allowed, attempt number, submittedAt, late flag, status, final score/max if real, Review/View. Status/user filter, cursor pagination; no peer leaderboard. Drafts if backend returns are distinctly Draft (not gradable). No generic global counts from partial page. 
Leaders can read submitted code and annotate numbered lines. Unsubmitted code remains private to its author. Pair the read-only source with a score and **Extra notes** form. On narrow screens stack the code above the form. Preserve rubric access, the assignment revision, author and submission time. Written and project reviews retain their work and review panels.

- Code review is manual only. Require an integer score within the revision maximum and a line comment, extra notes or both. Provide edit and remove controls. Show students comments only after publication.
- The server records reviewer identity and time. Prevent self-grading. A correction requires confirmation and a private reason. Preserve earlier reviews and handle stale grades by comparing the saved version with the leader’s unsaved inputs.
- Keep previous automated history separate. A leader can review an older submitted attempt whose automated evaluation stalled or failed. Never include hidden case data in a review.
Progress admin page filter track/week, each student aggregate from /admin/cohorts/:id/progress, latest status and real best score/denominator where supplied; bounded paginated list. No public ranking, cross-cohort blend or guessed grade.

## Acceptance

- Leaders author both tracks and all assignment kinds, configure starter languages, deliverables and sample/hidden tests, preview safe student view and publish real eligible revisions.
- Immutable revised assignment restrictions, cutoff, current scope and unauthorized access upheld. No hidden test leakage from preview/result.
- Verify inline comments, extra notes, name, EAT timestamp and score on both sides. Check that the submitted code is unchanged after correction.
