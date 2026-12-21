# Phase 03 — Cohort registration and admissions

**Depends on:** 01–02.  
**Owns:** semesters, cohorts, registration windows, applications, approval, cohort enrolments.  
**Work packages:** 03a cohort lifecycle/public projection; 03b application form/API; 03c decisions, enrolment and emails.

## Registration workflow

1. Leader creates a semester and cohort (e.g. Spring 2027) and configures a public slug, description, start/end dates, registration start/end and optional capacity. Draft cohort is private.
2. Leader publishes cohort and enables applications. A shareable public route is `/register/<cohort-slug>`. No invite code needed; link only identifies a cohort, not authority to join.
3. Student signs in with verified personal email (magic link, Google or GitHub). The personal-email policy applies at this step. Return to registration after safe auth redirect. A signed-in student without a membership is an applicant only.
4. Student enters application details, confirms email is personal (not USIU), accepts current privacy notice and submits. Server rechecks email and the application window. Display in-app confirmation with status PENDING; no automatic access to coursework.
5. Leader sees the backlog, can filter and inspect applications, approve or reject; optional internal reviewer note and separate applicant-facing reason. Decision is final for that application unless an audited reopen action is used.
6. Approve creates or reuses active club MEMBER membership and creates one cohort enrolment, atomically. Preserve a pre-existing LEADER role. If capacity has been reached, fail with conflict; if applicant has removed/suspended club membership require explicit restoration first.
7. Notify student by Resend after transaction. An enrolled student can immediately sign in and access published cohort content regardless of notification delivery. Reject leaves applicant identity and own status accessible but grants no new access.

## Data

| Table | Fields beyond shared columns |
|---|---|
| semesters | name, slug unique, start_date, end_date, status PLANNED / ACTIVE / COMPLETED / ARCHIVED |
| cohorts | semester_id FK, name, slug unique, public_description, lifecycle DRAFT / UPCOMING / ACTIVE / COMPLETED / ARCHIVED, registration_enabled boolean, registration_opens_at, registration_closes_at, starts_at, ends_at, capacity nullable positive int, published_at nullable |
| applications | cohort_id FK, user_id FK, email_snapshot, full_name, programme_of_study, year_of_study nullable, motivation, personal_email_confirmed boolean, privacy_notice_version, consent_at, status PENDING / APPROVED / REJECTED / WITHDRAWN, submitted_at, reviewed_at nullable, reviewed_by_user_id nullable, reviewer_note nullable, public_decision_message nullable |
| cohort_enrolments | cohort_id FK, user_id FK, status ACTIVE / COMPLETED / WITHDRAWN, enrolled_at, completed_at nullable, withdrawn_at nullable, approved_application_id nullable FK, created_by_user_id |

Unique (cohort_id,user_id) on applications and enrolments. Admission email snapshot is verified canonical user.email, not editable form text. Required lengths: full name 2–100, programme 2–120, motivation 20–2000, year optional integer 1–8, personal confirmation true. Privacy notice version must equal configured current version; use explicit consent timestamp. Collect only necessary fields. Dates ordered: start<=end, opens<closes<=ends; registration may overlap cohort start if leader chooses. Slugs lower-case URL-safe, stable after publish.

## Lifecycle and invariants

Cohort lifecycle DRAFT -> UPCOMING -> ACTIVE -> COMPLETED -> ARCHIVED; leader explicitly transitions. Publish via DRAFT -> UPCOMING (sets published_at); public cohort projection hides entirely if DRAFT/ARCHIVED. Registration is open only if cohort published, lifecycle UPCOMING/ACTIVE, enabled true and server time in [opens, closes). Leader may close registration immediately and approve previously submitted applications after deadline. No approval for completed/archived cohorts. Capacity counts active enrolments; lock the target user first and then the cohort row before any enrolment creation/withdrawal to serialize capacity checks. Completing a cohort uses a cohort lock and conditional updates without acquiring new user locks; all enrolment operations recheck lifecycle under the cohort lock. Decreasing capacity below current active count rejected.

Application PENDING -> APPROVED, REJECTED or WITHDRAWN. Applicant may withdraw own pending application only. Leader may reopen a rejected/withdrawn application to PENDING when necessary; audit; no reopening an approved record to undo enrolment. Enrolment withdrawal is a separate admin action. No duplicate application: same idempotency replay returns existing, another payload returns 409; own pending application may be edited before window closes (version check); keep consent current. Reopening a rejected/withdrawn application does not automatically approve it.

Enrolment ACTIVE -> COMPLETED or WITHDRAWN. Completing a cohort requires active enrolments moved to COMPLETED in same transactional operation (or complete individual enrolments earlier); history visible to completed students in read mode. Withdrawn users lose access but history stays intact. Club removal withdraws all active enrolments and blocks even completed-cohort reads while membership removed. Only explicit admin re-enrol action restores an eligible withdrawn enrolment (capacity and membership rules). Leader direct enrolment of active club member is allowed with audit; it cannot bypass suspension, capacity or archived/completed cohort checks.

Approval transaction: resolve IDs, lock user then cohort then application per 01, validate pending and version + verified identity + eligibility + capacity, upsert active club membership if absent, create the enrolment or reuse an existing ACTIVE enrolment for the same user without counting it twice (explicitly restore a WITHDRAWN enrolment only if eligible and approved; COMPLETED cannot be reactivated), update application decision, insert audit/outbox rows. Use unique constraints and idempotency on repeats. Never send email inside transaction.

## Routes

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET | /public/cohorts | P | Published cohorts; filters lifecycle, registrationOpen; public metadata only |
| GET | /public/cohorts/:slug | P | Public name, description, dates, registrationOpen; no roster/application counts |
| GET/POST | /admin/semesters | L | List / create name, slug, startDate, endDate |
| PATCH | /admin/semesters/:id | L | Editable fields, status, version; valid lifecycle |
| GET/POST | /admin/cohorts | L | List / create semesterId, name, slug, description, dates, registration settings, capacity? |
| GET/PATCH | /admin/cohorts/:id | L | Admin details/counts / editable settings, version |
| POST | /admin/cohorts/:id/transition | L | lifecycle, version; publication/completion rules |
| POST | /cohorts/:cohortId/applications | U | fullName, programmeOfStudy, yearOfStudy?, motivation, personalEmailConfirmed, privacyNoticeVersion; 201 |
| GET | /me/applications | U | Own applications, cohort summary, public status/message |
| GET/PATCH | /me/applications/:id | U-own | Detail / allowed form fields + version while pending/open |
| POST | /me/applications/:id/withdraw | U-own | version; status WITHDRAWN |
| GET | /admin/cohorts/:id/applications | L | Filter status, search, cursor; verified email and review summaries |
| GET | /admin/applications/:id | L | Full review DTO |
| POST | /admin/applications/:id/decision | L | decision APPROVE/REJECT, version, reviewerNote?, publicDecisionMessage? |
| POST | /admin/applications/:id/reopen | L | version, reason |
| GET | /me/cohorts | M | Own enrolled cohorts (include completed, label withdrawn without giving content access) |
| GET/POST | /admin/cohorts/:id/enrolments | L | List / direct enrol userId, optional note |
| PATCH | /admin/cohorts/:id/enrolments/:userId | L | status, version, reason; transitions and capacity checks |

Public registration page path is an information-architecture contract only; no UI implementation. Every private response excludes internal reviewer notes unless L. GET /me reads identity status even if no club membership.

## Acceptance criteria

- Anonymous user can see the registration details and open/closed state, but cannot submit until personal email verified.
- USIU-domain login and application submission rejected in server-side tests, regardless of client validation.
- Registration boundary, expired link, closed cohort, invalid consent, duplicate submissions and cross-user application reads fail correctly.
- Approve grants exactly one membership/enrolment and records audit/mail job. Two concurrent approvals cannot exceed capacity or create duplicates.
- Reject, pending and withdrawn applicants cannot access assignments; existing club membership alone does not grant cohort access.
- Notification failure leaves accepted access and decision intact; retry sends one logical decision message.
- Completing/withdrawing/removing users updates scoped access as specified and never deletes submissions or history.
