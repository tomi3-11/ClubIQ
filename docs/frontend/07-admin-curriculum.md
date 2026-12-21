# F07 — Leadership curriculum, roadmap editor and sessions

**Depends on:** F06, backend 04.  
**Work packages:** F07a track/catalogue; F07b versioned roadmap builder; F07c cohort rollout and sessions.

## Routes

| Page | Route | API (relative /api/v1) |
|---|---|---|
| Tracks and roadmap library | /admin/roadmaps | GET/POST /admin/tracks, PATCH /admin/tracks/:id; GET/POST /admin/roadmaps |
| Roadmap detail & revision list | /admin/roadmaps/[roadmapId] | GET /admin/roadmaps/:id; POST /draft, /unpublish |
| Create roadmap | /admin/roadmaps/new | POST /admin/roadmaps |
| Revision builder | /admin/roadmaps/[roadmapId]/revisions/[revisionId] | GET/PATCH /admin/roadmap-revisions/:id; POST /publish |
| Cohort roadmap assignment | /admin/cohorts/[cohortId]/roadmaps | GET/POST /admin/cohorts/:id/roadmaps |
| Sessions | /admin/sessions?cohort=[id] | GET /cohorts/:id/sessions |
| New session | /admin/cohorts/[cohortId]/sessions/new | POST /admin/cohorts/:id/sessions; scoped cohortRoadmaps |
| Session detail/edit | /admin/sessions/[sessionId] | GET /sessions/:id; PATCH /admin/sessions/:id |

L only. Scope to selected cohort for session lists; no unsupported all-cohort endpoint. Roadmap templates independent of actual cohort sessions.

## Track and roadmap library

Cards or table: track chip, title, current published revision, draft flag, week count when available, last updated if returned, actions Open/Preview public/Unpublish. Filter by track. Separate track management tab (same route) table of slug/name/order/status with create/edit/archive form. Use existing track IDs, seed initial LeetCode and App Factory from backend, not hardcoded UI-only tracks. New roadmap form track, unique slug, title, summary; creates draft. Public preview actual public link only when published. Draft preview is inside authorized editor, not public URL.

## Roadmap builder

Editorial authoring: left week-outline rail (240px) with Week number and title, current selected; center content editor (max 800px), right optional contextual live preview if wide or toggle Preview. Header breadcrumb Roadmap / Revision n, Draft/Published, Save, Publish, Create draft when viewing published. Revision history shows number, state and published timestamp; current public pointer clearly labeled; historical immutable version. Clone current/selected published revision into new draft via backend; conflict if existing draft → open it.

- Add week, reorder by drag handle *and* accessible up/down, remove draft week with confirmation if has sessions. Renumber ordered weeks locally, validate contiguous sequence before save. Each week fields title, milestone optional, objectives as list, resources title/HTTPS URL. No invented backend curriculum taxonomy or private assignment/hidden test fields.
- Nested session template list within selected week: title, description, objectives, optional suggested weekday and duration, position. Add/remove/reorder draft; multiple sessions supported. Suggested day not actual scheduled date. Use readable form labels, no giant nested table; mobile outline becomes dropdown/week selector.
- Save entire validated draft structure using PATCH revision + expected version; prevent unsaved navigation/reorder loss; 409 conflict offer reload/copy user text. Preview as public accordion using same display component, from in-memory authorized draft and clearly marked Draft preview. Never put draft in public cache.
- Publish confirmation shows current revision number, weeks/templates and "Public roadmap will update; cohorts already pinned to a version will remain unchanged." Validate at least one week and template; server handles. After success immutable view with new draft CTA. Unpublish via parent roadmap with confirmation; preserves pinned cohort history.

## Cohort rollout

Cohort Roadmaps tab cards for each attached track and pinned revision, selected version date, session count if supplied. Add track -> select published revision from authorized library; verify track/cohort constraints. Optionally prefill actual dates from template suggestion and cohort start; leader reviews and confirms explicit schedule before create, all in EAT. Mark initial created sessions DRAFT unless backend defaults otherwise. Prevent replacement once sessions/work exists (explain why); don't offer "overwrite cohort" action. Member sees pinned curriculum not new public revision.

## Session scheduling

Table/grid grouped by selected cohort/week and track. Columns title, week, track, actual start/end (EAT), state Planned / Completed / Cancelled, visibility Draft / Published. Calendar view optional only using real dates; list primary. Create: pinned cohort roadmap, week, optional template or extra session, title, description, start/end, location/link. Prefill from template when chosen but explicit date confirmation; validate ownership and end > start. Extra/Sunday sessions supported. 
Session edit: overview/detail, full form with Save version, separate Publish (visibility) and Mark completed/Cancel actions (status). Explain cancellation blocks new work while preserving historical submissions/attendance. Reschedule audited; no hard delete or automatic completion based on clock. Show links "Attendance", "Session report", "Assignments" to owning page once phases available. Do not show private location in public roadmaps. Completed/archived cohort prevents new scheduling.

## Acceptance

- Create/edit/reorder draft weeks/templates accessible on mobile and keyboard; clone/publish/unpublish with explicit confirm; public sees published only.
- Cohort pin and actual session schedule unaffected by later template revision. Multiple weekly/extra/cancelled/rescheduled sessions handled. No day hardcoding or stale version overwrite.
- Session detail links to correct cohort-scoped reports, attendance and assignments; no unauthorized admin access.
