# F04 — Member learning workspace

**Depends on:** F02–F03; backend 03–06. F05 handles assignment editor/submission.  
**Work packages:** F04a dashboard/cohort roadmap; F04b sessions/assignment list; F04c reports/directory/progress.

## Pages

| Page | Route | Read endpoints |
|---|---|---|
| Restricted overview | /app | /me, published Friday Studio cohort, own application for that intake |
| Member overview | /app?cohort=[id] | /me, /me/cohorts, /cohorts/:id/sessions, /cohorts/:id/assignments, /me/progress?cohortId=... |
| Learning roadmap | /app/cohorts/[cohortId]/roadmap | /cohorts/:id/roadmaps, /cohorts/:id/sessions, /cohorts/:id/assignments, /me/progress |
| Sessions | /app/cohorts/[cohortId]/sessions | /cohorts/:id/sessions |
| Session detail | /app/sessions/[sessionId] | /sessions/:id, scoped cohort assignment list, /reports scoped session |
| Assignments | /app/cohorts/[cohortId]/assignments | /cohorts/:id/assignments; /me/progress scope |
| Assignment detail/workspace | /app/assignments/[assignmentId] | F05 |
| Progress | /app/cohorts/[cohortId]/progress | /me/progress, /me/attendance (filters) |
| Report library | /app/reports | /reports (authorized filters) |
| Report detail | /app/reports/[reportId] | /reports/:id, /files/:id/download authorized only |
| Directory | /app/members | /members, /members/:userId minimal fields |
| Account settings / applications | /account/profile, /account/applications | F03 |

The restricted overview and personal account pages follow F02 and F03. All learning pages require active membership. Resolve the selected cohort from eligible enrolments and reject inaccessible deep links. Completed enrolments are read-only. Withdrawn enrolments provide no cohort access.

## Overview

Functional first screen, not marketing landing. At top H1 "Overview" + date/active cohort and optional "View roadmap". A single forest/sage next-session feature card with actual track, title, time EAT, location link if permitted, CTA "Session details". If none, honest empty state. One row of useful compact summary metrics (e.g. work completed x/y, pending reviews if available, latest feedback), only based on backend progress/assignment data and correctly labelled scope. Omit unavailable stats instead of invented numbers.

Main desktop grid 2/3 + 1/3:
- Upcoming work list, ordered by deadline, grouped Due soon / Later or all as supported; title, track, due date, actual own status, CTA continue/open. Don't mark overdue if accepted late; use server deadline for display. Past assignments in history list.
- Cohort at-a-glance two track progress rows with actual completed/total assignments and link to selected track. Recent session report links or latest evaluation only where fetched authorized data supports it. No leaderboard, points/streaks, announcements or notifications without backend capability.
- Below: upcoming sessions and reports if useful; don't repeat same CTA in three cards. Mobile stack work first after session.
- No cohort enrolment: state "You're a club member but not enrolled in a cohort"; links to open cohorts, directory, club-wide reports. Historical cohort select permitted active members, write controls removed.

## Member roadmap

Use same week/milestone visual language as public roadmap but with pinned cohort revision and progress. Header actual cohort, active/completed badge, track selector (LeetCode/App Factory or later tracks). Weeks are navigable accordion/timeline, show actual status from relevant assignments and sessions, not a forced linear unlock. Expanded:
- Curriculum outcomes, templates and resources.
- Actual session instance(s), status Planned/Completed/Cancelled, day/time EAT (not assumed weekly dates), links to session detail.
- Published assignments with own draft/submitted/evaluating/graded/late states and due date, direct link.
- Progress count for that week if real data; no "locked" state solely because previous work incomplete.

Show pinned revision label, no public-current version substitution. Session/template absence is transparent. Completed cohort read-only state and historical feedback. Responsive timeline remains usable without graphical connector.

## Sessions

List with filters track, week, date/status; simple list/grouped by week or schedule cards (reference two-column on desktop, one on mobile). Each card title, track/week, date/time, location (only authorized), status, details link. Default upcoming then past with filters; cancelled prominent label and no work start per backend. Details: header with schedule and state, topic/description/objectives if returned, allowed meeting/location link, linked authorized assignments and published report, related resource link from pinned curriculum where available. Personal attendance record link to progress. No roster of other students.

## Assignments list

Scheduled work becomes visible only at its release time. For active enrolments with no released work, explain this on the overview and unfiltered assignments page. Link to the next published session when available. Keep future assignment details private.

Title + cohort/track filters, week and status filters based on API, real count if known. Table/list columns title, track/week, due, kind (Code / Report / Project), own status/score if graded, action. Labels "Start", "Continue draft", "View submission" correspond to backend state and permission. Closed/archived/completed are read-only, not actionable, except allowed result viewing. Grade score shown as score/max, no arbitrary percentage if no denominator. Use no unreturned problem difficulty or arbitrary point ranks. Filter empty state resets filters. F05 implements detail and workspace.

## Progress

Track selector and date/scope as supported. Overall completed/total published applicable work, latest attempt and best graded score from backend, weekly table or accessible progress strips labeled with real numerator/denominator. With no released assignments, explain that there is no progress to track yet. Attendance tab/list with Present/Absent/Excused/Late/Unrecorded (missing record not absent), actual session date/topic. Only own history. Use counts where appropriate; chart optional only if genuine comparison, with accessible table and explicit units.

## Reports and directory

Reports library: article cards or compact editorial list with title, summary, date, cohort/track where returned, actual author if allowed, search/filter only supported fields (cohort, semester, session, date); minimal visual using sage surface, approved attachment thumbnails only if READY and authorized. Reader: constrained width 65–75 chars, heading, metadata, TOC for long headings optional, rendered sanitized Tiptap content including authorized embedded images and safe links. No member export controls because backend exports leader-only. No draft access, no public share URL. 
Directory list (minimal roster only) name, role, optional avatar/initials; no private email, applications, grade, attendance or cohort data. Use client filter only for already fetched rows clearly labeled, or actual supported server search; no claim full roster if page partial. Detail only allowed DTO; no admin controls.

## Acceptance

- Active student sees actual cohort-pinned roadmap, sessions, assignments and own progress; member without cohort sees allowed club data; completed cohort read-only; revoked access invalidates state.
- Session/assignment/report deep links check resource ownership and visibility; no exposed student PII or peer submissions.
- All filters and links functional with empty/error states, no hardcoded dates, grades or counts, mobile reading experience and keyboard navigation.
