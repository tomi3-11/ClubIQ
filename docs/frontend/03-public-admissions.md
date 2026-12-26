# F03 — Public pages, authentication and cohort registration

**Depends on:** F01–F02; backend 02–04.  
**Work packages:** F03a home/public roadmaps; F03b cohorts/registration; F03c identity/account.

## Page inventory

| Page | Route | Data |
|---|---|---|
| Home | / | GET /public/roadmaps, /public/cohorts; approved editorial content |
| Programs | /programs | Programme documents, published schedule, roadmap and Friday cohort projections |
| Public roadmap index | /roadmaps | GET /public/roadmaps and the first published programme curriculum |
| Public roadmap detail | /roadmaps/[slug] | GET /public/roadmaps/:slug |
| Sessions | /sessions | Published semester dates and matching public roadmap weeks |
| Resources | /resources | Public programme roadmaps and online guides for published topics |
| Community | /community | Approved editorial summaries of the 2026 projects and industry experiences |
| Partners | /partners | Public contribution opportunities and local proposal templates |
| Cohort directory | /cohorts | GET /public/cohorts |
| Cohort registration | /register/[slug] | GET /public/cohorts/:slug, GET /me, own application list; POST /cohorts/:cohortId/applications |
| Sign in / email sent / error | /sign-in, /auth/check-email, /auth/error | Auth.js /api/auth/* |
| Invite acceptance | /invite/accept | POST /member-invites/accept after verified sign-in |
| Portal entry and applications | /account, /account/applications | GET /me, /me/applications |
| Application detail | /account/applications/[id] | GET/PATCH /me/applications/:id; POST /me/applications/:id/withdraw |
| Account settings | /account/profile | GET/PATCH /me, Auth.js sign out |
| Privacy | /privacy | Approved privacy notice matching backend configured version; no invented policy |

All API paths relative to /api/v1 except Auth.js. Public pages may be split into editorial sections, not extra database-backed services. No private sessions, reports, roster, partners or assignment data in public view.

## Home

Use the [public shell](02-shell-routing.md) in this order — Home, Programs, Roadmaps, Sessions, Resources, Community, Partners. Sign in and Join cohort are separate actions. Each item must resolve to implemented content. Dedicated public pages follow the approved batch sequence.

- Introduce App Factory at USIU-Africa with a two-column editorial hero, a captioned workshop illustration, a Friday cohort link and a Roadmaps link. Stack the content on mobile.
- Label historical accomplishments with the reporting year. Use documented aggregate outcomes and selected projects only. Never use the private partner registry or unpublished records as a public source.
- Present two complementary tracks. The ten Wednesday LeetCode and DSA sessions begin 13 January 2027 and require no registration. The twelve Friday Studio sessions begin 15 January 2027. Only Friday Studio accepts cohort applications, with intakes aligned to USIU-Africa semesters.
- Link published curricula and use the semester schedule for session times. Show the actual Friday registration status in the next-cohort callout. Offer Join cohort only for the open, published Studio intake with a configured privacy notice. Never substitute another intake.
- Keep detailed curriculum, schedule, learning resources and partnership information on their respective pages.

## Programs

Explain the student experience, time commitment and assessment for each track. Keep Friday's proposed 100-point breakdown separate from the DSA percentage weights. Show the first session dates in East Africa Time. Link each track to its published guide. Only the Friday Studio callout may offer registration.

## Roadmaps

The index opens the published Friday Studio curriculum by default, falling back to DSA if that is the only published programme track. Preserve the catalogue and pagination for other public entries. Direct slug routes show the requested published revision, with a route back to the index.

- Use a track switcher and a compact week menu. Derive phase ranges from published week metadata. Keep phase selections in the URL and omit phase filters when there is only one phase or none.
- Use numbered, expandable rows with thin dividers and a sage background for the expanded week. Present studio activities, deliverables and assessment side by side on desktop. DSA shows guided and backup problems, core work, the challenge or final reflection and a reasoning question. Stack the content on mobile.
- Allow keyboard expansion, a direct week jump, copying a week link and visiting a shared fragment after reload. Public browsing never indicates personal completion. Show actual review milestones and link them to the corresponding weeks.
- Use only published fields and safe external links. A missing or unpublished slug returns 404. Show distinct unavailable and empty states. Keep private submissions, grades, meeting links and drafts out of the public site.

## Sessions

Show the next four planned sessions that have yet to end. Use East Africa Time. Filter both the upcoming sessions and the full monthly timetable by track. Keep cancellations visible in the timetable. Only show a public week title, goals and link if the scheduled week belongs to the current published revision. Keep Wednesday practice open without registration.

## Resources

Support keyword search and category filtering together. Show a result count and a clear way to reset an empty search. Link to published roadmaps and offer online exercises only while their corresponding topics are published. Keep source documents, facilitator reports and private links off the shelf.

## Community and Partners

Label historical achievements with their year. Identify the scope of the university-wide Innovation Challenge and present the three Kasi na Maono selections with team and project names only. Keep documented visits, recruiting events and workshops distinct from active partnerships. Caption illustrative imagery.

Offer mentoring, technical resources, workshops and project feedback as ways to help. Keep the private registry, agreements and personal contacts out of the public site. Visitors can edit and copy a proposal in their browser. Closing the dialog discards the text. The public contact channel is pending approval.

## Cohorts and registration

Cohort index shows published UPCOMING/ACTIVE/COMPLETED as available, open registration visually prominent. Cohort card with forest panel on feature next cohort, actual name, description, start/end, opening/closing date, state and CTA. No capacity count or fees/venue invented; only backend public fields. Filters Open/All if actual data; closed/upcoming labelled honestly. Link /register/[slug] for details whether open or closed; anonymous can share this URL.

Registration page two-column desktop: left editorial cohort info with dates and joining steps; right focused form card (max 600px). Mobile one column, form accessible near top. Form flow:
1. Anonymous visitor sees cohort detail and clear personal-email requirement: "Use a personal email address, not your USIU email." Sign-in/verify CTA returns to exact local registration route. Google and GitHub sign-in available. No form submission before verified U.
2. Verified identity card (email read-only, Verified; change account link signs out) and actual open state. If existing application, show status/detail instead of another form; if already eligible enrolled, link learning workspace. Server enforces personal email again.
3. Form labels Full name, Programme of study, Year of study (optional), Motivation (20–2000 chars), required personal email confirmation check and privacy notice acknowledgment (configured version, actual privacy link). No student ID, phone, demographic fields. Validate lengths/types per backend (full name 2–100, programme 2–120, year 1–8 if present). Save in working form memory only, no persistent PII.
4. Submit stable idempotency key; display pending spinner. After success navigate own application detail with status PENDING. Copy: "Application received. A leader will review it." Not "You're enrolled". Show safe retry/conflict/window-close state; preserve unsent form where possible. No fake email success promise.
5. In-app application status independent of mail. Approved CTA "Open cohort" only after /me confirms active membership/enrolment. Rejected shows publicDecisionMessage only, not internal note. Pending applicant can edit while window open, withdraw with confirmation. Withdrawn/reopened state accurate. Re-application respects one application per cohort; no duplicate route bypass.

Closed/unpublished/cohort completed: show actual state and no submit; anonymous can browse other open cohorts. Applicant arriving with blocked institutional email/unverified claim receives clear sign-in alternative. Never expose leader notes, applicant counts, roster or private cohort IDs beyond backend authorized DTO.

## Authentication and profile

Desktop centered auth form on pale canvas with narrow green brand panel only if useful; mobile single panel. Email link field, "Send sign-in link", divider "or", "Continue with Google", "Continue with GitHub". No password, reset password, other providers, demo login or explicit "choose leader" switch. Auth errors: unverified/missing/non-personal provider email, account link requires existing method, expired/reused magic link, provider unavailable, rate limit (Retry-After). Avoid email enumeration; check-email screen generic "If eligible, a link has been sent", resend according to quota. Never log/display raw token. Auth callbacks handled by real Auth.js, safe local return URL. Invite token accepted only after same verified email; keep it transient (no analytics/referrer/storage); show expired/revoked/mismatch, not generic successful join.

Keep Account settings and My applications in the current portal layout. Regular users get the restricted overview at /app. Show the verified personal email as read-only, allow versioned display name changes, and show membership status and Sign out. Preserve unsaved edits and explain conflicts when another tab changes the name. Reuse the existing sign-in flow for sensitive operations that require fresh verification.

List the user's own applications with cohort, submission date and status. Detail pages show their submitted fields, decision date when available and the student-facing message. Check ownership even for leaders viewing their personal applications. Pending edits and withdrawals require the current version.

## Acceptance

- Both published tracks visible and interactive on desktop/mobile, content based on backend, not screenshots' sample topics. Public navigation/share links work when logged out.
- Valid verified personal registration -> pending account -> leader approval -> membership workspace. Closed registration, blocked email, duplicate, rejected/withdrawn and link expiry states verified.
- Applicants see the restricted portal and their own application status while waiting for approval. Private learning content requires an active membership and the appropriate enrolment. Status remains available when email delivery fails.
- Forms/errors keyboard-accessible and consent explicit; public page source/cache contains no private data. No demo-only copy, fake counts or inert controls.
