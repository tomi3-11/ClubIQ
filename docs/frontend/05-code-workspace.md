# F05 — Student assignments, submissions and coding workspace

**Depends on:** F04 and backend 05–06. Uploads require scanning.
**Work packages:** F05a assignment details + non-code submissions; F05b Monaco + draft persistence; F05c submission and manual feedback.

## Pages / routes

| Page | Route | API contract |
|---|---|---|
| Assignment details / work surface | /app/assignments/[assignmentId] | GET /assignments/:id, GET/POST /assignments/:id/submissions |
| Own draft workspace | /app/assignments/[assignmentId]/work/[submissionId] | GET/PATCH /submissions/:id; POST finalize; uploads as applicable |
| Attempt detail | /app/submissions/[submissionId] | GET /submissions/:id, GET /submissions/:id/evaluations, GET /evaluations/:id |

Own-active only writes; leaders with active own enrolment use same student workspace for themselves. Scope validation on both assignment and submission IDs; immutable attempts viewed separately. Do not persist draft code in public/client persistent cache; server is source of truth.

## Assignment overview

H1 actual assignment title; path Cohort / Track / Week / Session; deadline EAT, state, assignment kind, maximum score, attempt used/limit if provided; instructions, rubric if provided, expected deliverables, allowed languages/public examples for CODE. Side context card containing latest attempt state, Start/Continue draft, View attempts; completed/closed read-only. Existing draft reused via POST if no loaded draft; backend is authoritative. Show version changed/revision conflict and how to refresh; don't silently apply new starter code to existing solution.

For REPORT/PROJECT, use two-column instructions and submission form on desktop, stacked on mobile. Fields driven by requiredDeliverables: written text response (limit 32KiB), HTTPS repo URL, PDF report (<=10 MiB). PDF picker clearly indicates actual format and size; no DOCX/ZIP unless backend later supports. User can choose, cancel before upload, upload progress → verifying/quarantine → READY / rejected. Use POST /files purpose STUDENT_REPORT bound to existing draft; SDK /files/upload; GET /files/:id state; attach READY IDs by PATCH draft; DELETE unreferenced with confirmation. Show "File scanning unavailable" if gate off; not a fake upload. Never use direct public Blob URLs. Allow actual ready file download via authorized route. Save draft separately from Finalize.

## CODE workspace — original ClubIQ learning studio

Inherit light canvas/forest brand. No third-party judge clone, excessive panels or game-like streaks. Workspace full available width with collapsible sidebar; narrower app header, top action bar:
- Breadcrumb assignment title, state and deadline.
- Language select keys javascript/python/cpp from allowed_languages, actual labels/compiler version if backend supplies; do not let client choose provider IDs.
- Show draft save status and the **Save draft** and **Submit for review** actions.

Wide layouts pair instructions, the rubric and public examples with a resizable Monaco code pane. The editor supports the assignment’s languages and a plain textarea fallback. Narrow screens use keyboard-accessible Problem and Code tabs. Keep Evaluation below the editor in both layouts.

## Draft and evaluation flow

1. POST /assignments/:id/submissions returns draft/resumes; initialize source from chosen language starter on new untouched draft. On language change confirm replacement if unsaved source; no automatic conversion. Store draft in memory per submission/language until server PATCH succeeds; explicit save and debounced save (e.g. 1.5s idle), serialized version updates. Prevent navigation loss with dirty warning, avoid storing sensitive code in localStorage. Bound source <=64KiB UTF-8.
2. Show **Manual review only**. Code execution, sample runs, custom input and automated grading are disabled. Public examples remain available for reading.
3. Confirm the deadline, remaining attempts, deliverables and immutable submission. Save the latest draft and finalize once with its version and an idempotency key. The server sets REVIEW_PENDING. Check for review reloads the signed evaluation without resubmitting.
4. Show the original submitted code in a read-only editor. Under Evaluation, show the score, reviewer’s display name and review time in EAT. **Reviewed code** places comments beneath their original lines. **Extra notes** contains overall feedback. Corrections retain prior reviews. Never show private correction reasons.
5. While editing a later draft, show the most recent graded attempt for the same revision, explicitly labelled with the earlier attempt number. Never place its comments on the new draft.
6. Keep older execution results separate and read-only. Never show hidden test data, provider tokens or raw diagnostics.

## Acceptance

- Save, reopen and submit code on desktop and mobile. Verify the original source and language survive a review and correction.
- Confirm a student can find the reviewed attempt and navigate comments and extra notes by keyboard. Verify other students cannot open it.
- Required deliverables, attachment quarantine, deadline, closed status, stale version, attempt limit and permission changes all visible with safe actions.
- Final confirmation clear, controls disabled only as needed and accessible; real grades/feedback and attempt results render; no arbitrary execution in browser/server, no fake grading.
