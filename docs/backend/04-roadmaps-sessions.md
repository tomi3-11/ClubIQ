# Phase 04 — Roadmaps and sessions

**Depends on:** 03.  
**Owns:** learning tracks, reusable roadmap revisions, public publication, scheduled sessions.  
**Work packages:** 04a templates and publication; 04b cohort rollout; 04c sessions and visibility.

## Model and behaviour

Two initial tracks: `leetcode` (typically Wednesday algorithmic sessions) and `app-factory` (typically Friday cohort/project sessions). Days are programme defaults, not hardcoded restrictions. Both use the same model and support multiple sessions/assignments per week; allow additional tracks later without schema changes.

A roadmap is a reusable curriculum template for a track, with ordered weeks, milestones, session topics, objectives, resources and optional prerequisites. A version published to the public site is immutable. Leaders edit a draft copy and publish a new revision; the public read endpoint never reads draft rows. Keep previous versions for historic cohorts. Unpublishing hides public content without deleting enrolled cohort history. A cohort can select one pinned revision per track and receive actual scheduled session instances; existing cohorts do not silently change when a new version of a roadmap is published.

## Data

| Table | Fields beyond shared columns |
|---|---|
| tracks | slug unique, name, description, sort_order, archived_at nullable |
| roadmaps | track_id FK, slug unique, title, summary, current_public_revision_id nullable FK, archived_at nullable |
| roadmap_revisions | roadmap_id FK, revision_number, status DRAFT / PUBLISHED, title_snapshot, summary_snapshot, published_at nullable, published_by_user_id nullable |
| roadmap_weeks | roadmap_revision_id FK, week_number positive, title, objectives JSON string array, milestone nullable, resources JSON allowlisted URL/title pairs |
| roadmap_session_templates | roadmap_week_id FK, position, title, description, objectives JSON, suggested_weekday nullable (1–7), suggested_duration_minutes nullable |
| cohort_roadmaps | cohort_id FK, track_id FK, roadmap_revision_id FK, assigned_at, assigned_by_user_id |
| club_sessions | cohort_roadmap_id FK, roadmap_session_template_id FK nullable (extra session allowed), week_id FK, title, description, starts_at, ends_at, location_or_meeting_link nullable, status PLANNED / COMPLETED / CANCELLED, visibility DRAFT / PUBLISHED |

Unique (roadmap_id,revision_number), one DRAFT per roadmap (partial unique index), unique (revision_id,week_number), unique (week_id,position), unique (cohort_id,track_id). On cohort attach verify revision's roadmap belongs to track, revision published, and cohort not completed/archived. Session week and optional template must belong to pinned revision; enforce in DB where practical and service invariants. Normalized week/session data, not an arbitrary page blob. Public Markdown-like descriptions sanitized; resource URLs allow only safe https links; do not include private meeting links in public projections.

## Operations

- Create roadmap with initial draft. Edit ordered weeks and templates, then publish with a transaction that validates contiguous weeks/order, unique topics as needed, and no missing titles/objectives. At least one week and session template required for publication.
- Publishing freezes revision, updates public pointer, writes audit and invalidates public cache. Draft edit uses expected version. Create next draft by cloning current published revision; publishing changes public pointer only. Unpublish clears pointer; previous published revisions remain pinned for cohorts.
- Assign one published revision per cohort+track. Create planned session instances using explicit scheduling inputs or seed from suggested weekdays relative to cohort start; leader confirms actual dates/times before publish. Avoid hardcoded Wednesday/Friday; holidays and extra Sunday sessions allowed.
- Once cohort uses a pinned revision, prevent replacement if sessions/reports/assignments exist; new cohort or explicit future migration required. This avoids orphaning submissions. A session can be rescheduled/cancelled with audit; keep historical attendance and submissions. A planned session can be marked completed, never auto-completed based solely on time.
- Members in active/completed enrolments may view published sessions for their cohort only. Leaders may read all private sessions. Public roadmaps include curricular data only, not live private session links, attendance, student identities, assignments, grades or unpublished content.
- Future public page routes: /roadmaps and /roadmaps/<roadmap-slug>. Public roadmaps list both tracks and ordered weeks with nested session templates. Stable slug and published version support dynamic roadmap timelines later; no UI specified here.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET | /public/roadmaps | P | Published roadmap summary, track, week/milestone counts, current revision |
| GET | /public/roadmaps/:slug | P | Current published revision, ordered weeks and template summaries |
| GET/POST | /admin/tracks | L | List / create slug, name, description, sortOrder |
| PATCH | /admin/tracks/:id | L | Name, description, sortOrder, archive flag, version |
| GET/POST | /admin/roadmaps | L | List/filter track / create trackId, slug, title, summary (creates draft) |
| GET | /admin/roadmaps/:id | L | Roadmap + version summaries |
| POST | /admin/roadmaps/:id/draft | L | Clone optional published revisionId; conflict if existing draft |
| GET/PATCH | /admin/roadmap-revisions/:id | L | Full draft/published data / draft title, summary, ordered weeks/templates + version (validated transactional replacement of draft children) |
| POST | /admin/roadmap-revisions/:id/publish | L | version; freeze + public pointer |
| POST | /admin/roadmaps/:id/unpublish | L | version; remove public pointer |
| GET/POST | /admin/cohorts/:id/roadmaps | L | List / attach revisionId, optional explicit session schedule |
| GET | /cohorts/:id/roadmaps | C/L | Pinned track curriculum; private enrolment check |
| GET | /cohorts/:id/sessions | C/L | Filter track, week, date/status, member published only |
| GET | /sessions/:id | C/L | Own-cohort session detail; member published only |
| POST | /admin/cohorts/:id/sessions | L | cohortRoadmapId, weekId, templateId?, title, description, startsAt, endsAt, location? |
| PATCH | /admin/sessions/:id | L | Editable schedule/content, explicit visibility/status, version; no destructive delete |

## Acceptance criteria

- Seed the two tracks without hardcoding their content; leader can add a new track.
- Public endpoint returns only published roadmap data, draft edits cannot leak before publish and unpublishing takes effect promptly.
- Publishing new revision leaves historic cohort sessions and pinned curriculum intact.
- Multiple sessions in a week, rescheduled/extra sessions and cancelled sessions are preserved.
- Verify actual DB ownership of week/template/cohort links; cross-cohort member requests denied.
- Archived/cohort-completed records cannot receive new scheduled work. Public APIs never return private meeting links or student records.
