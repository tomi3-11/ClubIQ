# F05 — Student assignments, submissions and coding workspace

**Depends on:** F04; backend 05–07 with real evaluator/scan enabled before use.  
**Work packages:** F05a assignment details + non-code submissions; F05b Monaco + draft persistence; F05c async runs, finalization and feedback.

## Pages / routes

| Page | Route | API contract |
|---|---|---|
| Assignment details / work surface | /app/assignments/[assignmentId] | GET /assignments/:id, GET/POST /assignments/:id/submissions |
| Own draft workspace | /app/assignments/[assignmentId]/work/[submissionId] | GET/PATCH /submissions/:id; POST finalize; uploads/runs as applicable |
| Attempt detail | /app/submissions/[submissionId] | GET /submissions/:id, GET /submissions/:id/evaluations, GET /evaluations/:id |

Own-active only writes; leaders with active own enrolment use same student workspace for themselves. Scope validation on both assignment and submission IDs; immutable attempts viewed separately. Do not persist draft code in public/client persistent cache; server is source of truth.

## Assignment overview

H1 actual assignment title; path Cohort / Track / Week / Session; deadline EAT, state, assignment kind, maximum score, attempt used/limit if provided; instructions, rubric if provided, expected deliverables, allowed languages/public examples for CODE. Side context card containing latest attempt state, Start/Continue draft, View attempts; completed/closed read-only. Existing draft reused via POST if no loaded draft; backend is authoritative. Show version changed/revision conflict and how to refresh; don't silently apply new starter code to existing solution.

For REPORT/PROJECT, use two-column instructions and submission form on desktop, stacked on mobile. Fields driven by requiredDeliverables: written text response (limit 32KiB), HTTPS repo URL, PDF report (<=10 MiB). PDF picker clearly indicates actual format and size; no DOCX/ZIP unless backend later supports. User can choose, cancel before upload, upload progress → verifying/quarantine → READY / rejected. Use POST /files purpose STUDENT_REPORT bound to existing draft; SDK /files/upload; GET /files/:id state; attach READY IDs by PATCH draft; DELETE unreferenced with confirmation. Show "File scanning unavailable" if gate off; not a fake upload. Never use direct public Blob URLs. Allow actual ready file download via authorized route. Save draft separately from Finalize.

## CODE workspace — original ClubIQ learning studio

Inherit light canvas/forest brand. No third-party judge clone, excessive panels or game-like streaks. Workspace full available width with collapsible sidebar; narrower app header, top action bar:
- Breadcrumb assignment title, state and deadline.
- Language select keys javascript/python/cpp from allowed_languages, actual labels/compiler version if backend supplies; do not let client choose provider IDs.
- Save indicator "Unsaved / Saving / Saved / Save failed"; explicit Save, run controls, Finalize (forest primary; lime optional Run emphasis with dark ink). Clearly differentiate practice versus graded submission.

Desktop >=1024: horizontal resizable panes, left 40% instructions, right 60% code; minimum left 320px, code 420px; collapse shell or switch to tabs if available main width cannot fit; action bar does not clip. Left scrollable problem with tabs Instructions / Attempts (only meaningful when present), rubric, examples showing input/expected output public only, copy example, constraints from instructions, notes if backend supplied. No invented difficulty labels/tags. Right Monaco editor standard font 13–15px, line numbers, syntax matching, indentation, editor aria label, no inline fake AI completions. Proposed light editor background #FFFFFF and ink syntax palette tuned to contrast; optional editor-only dark mode with independently tested syntax theme, no global dark mode requirement. Keep editor loaded lazily and preserve unsaved code when changing panel/window.

Bottom right resizable results pane (~220px or expandable): tabs Sample cases / Custom input / Results based on mode. Visible stdin textarea for CUSTOM, sample cases read-only, Run sample / Run custom explicit buttons. Results show safe verdict, public stdout/stderr, expected output only sample, timing and memory with units where provided; horizontally scroll code/output inside region. Make console output escaped plain text, not HTML. On smaller screens use accessible tabs Problem / Code / Results to avoid squeezed split view; preserve content and selected state, full width and keyboard-accessible. Keyboard shortcuts optional discoverable (Ctrl/Cmd+S intercept only while editor focus for save; avoid browser traps, don't bind dangerous finalize). Screen reader or unsupported Monaco fallback accessible plain textarea preserving behavior. Resize handles keyboard alternative or preset sizes.

## Draft and evaluation flow

1. POST /assignments/:id/submissions returns draft/resumes; initialize source from chosen language starter on new untouched draft. On language change confirm replacement if unsaved source; no automatic conversion. Store draft in memory per submission/language until server PATCH succeeds; explicit save and debounced save (e.g. 1.5s idle), serialized version updates. Prevent navigation loss with dirty warning, avoid storing sensitive code in localStorage. Bound source <=64KiB UTF-8.
2. Before run or finalize, ensure current draft version saved (practice may use bounded sourceOverride). Run SAMPLE/CUSTOM via POST /submissions/:id/runs language, sourceOverride?, mode, stdin?; 202 evaluation ID. Show "Queued" and then "Running"; don't block app or treat queued as failed.
3. Fetch GET /evaluations/:id (safe status). For active own evaluation, explicit documented POST /evaluations/:id/refresh advances only that evaluation, on bounded backoff following backend 1,2,4,8 seconds then cap. Respect retry-after, quota/concurrency, pause when hidden/unmounted, resume after return; no hidden background endless polling or calls to internal scheduler. Recover evaluation IDs on reload from GET /submissions/:id/evaluations. No duplicate run on refresh.
4. Practice completed: display sample/custom results and feedback; no grade, no hidden tests. System error clearly separate from incorrect solution. Show unavailable/limit UI without promising exact result time; student can retry run when eligible.
5. Finalize: confirmation summarizes actual deliverables, deadline/late policy, attempts remaining, irreversible submitted snapshot. Save latest draft, require ready files/valid fields, send POST /submissions/:id/finalize with version+stable idempotency. Disable control while pending. Finalized -> immutable attempt detail; real state EVALUATING (code), REVIEW_PENDING (written/project), or GRADED. Don't treat 202 as successful grading. Cannot edit source/attachment after submit; new attempts if permitted.
6. Final evaluation shows safe public sample detail, aggregate hidden passed/total and general failure class, actual weighted score/max and leader feedback when available. Never request/test-management API or reveal hidden input/expected/actual output, provider token, raw diagnostic/stack trace. EVALUATION_FAILED: "Evaluation service couldn't complete this attempt. Your submission is saved." No zero score; leader retry only, student may refresh/view status (no run again as same final). Manual review pending display no made-up due time.

## Acceptance

- Compose/edit/save/run/finalize real own assignment on desktop and mobile, with resized panes and fallback editor; persisted drafts survive refresh, immutable attempt history correct.
- Practice does not consume final attempts or expose hidden cases, provider errors not graded as wrong. On reload/poll, evaluation states map correctly, no duplicate runs.
- Required deliverables, attachment quarantine, deadline, closed status, stale version, attempt limit and permission changes all visible with safe actions.
- Final confirmation clear, controls disabled only as needed and accessible; real grades/feedback and attempt results render; no arbitrary execution in browser/server, no fake grading.
