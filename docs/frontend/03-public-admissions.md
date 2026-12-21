# F03 — Public pages, authentication and cohort registration

**Depends on:** F01–F02; backend 02–04.  
**Work packages:** F03a home/public roadmaps; F03b cohorts/registration; F03c identity/account.

## Page inventory

| Page | Route | Data |
|---|---|---|
| Home | / | GET /public/roadmaps, /public/cohorts; approved editorial content |
| Public roadmap index | /roadmaps | GET /public/roadmaps |
| Public roadmap detail | /roadmaps/[slug] | GET /public/roadmaps/:slug |
| Cohort directory | /cohorts | GET /public/cohorts |
| Cohort registration | /register/[slug] | GET /public/cohorts/:slug, GET /me, own application list; POST /cohorts/:cohortId/applications |
| Sign in / email sent / error | /sign-in, /auth/check-email, /auth/error | Auth.js /api/auth/* |
| Invite acceptance | /invite/accept | POST /member-invites/accept after verified sign-in |
| Account/application list | /account, /account/applications | GET /me, /me/applications |
| Application detail | /account/applications/[id] | GET/PATCH /me/applications/:id; POST /me/applications/:id/withdraw |
| Account profile | /account/profile | GET/PATCH /me, Auth.js sign out |
| Privacy | /privacy | Approved privacy notice matching backend configured version; no invented policy |

All API paths relative to /api/v1 except Auth.js. Public pages may be split into editorial sections, not extra database-backed services. No private sessions, reports, roster, partners or assignment data in public view.

## Home

- Large editorial two-column hero (text ~55%, approved imagery ~45%; mobile stacks). Clear heading about learning/building with App Factory, 1–2 sentences on engineering practice, primary lime CTA "Explore cohorts" / "Apply now" only when open, secondary outline "View roadmaps". One approved real session photo or licensed illustrative art (caption if illustrative) with calm crop and rounded corners; omit image rather than misleading asset. Do not extract artwork from reference without permission.
- Below hero, compact facts strip derived from actual published data: number of available learning tracks, weeks of selected roadmap if meaningful, next cohort date if published; skip absent or ambiguous stats. No fixed 12/08/02 copied from demo.
- Two-track curriculum showcase: complementary cards for LeetCode and App Factory, plus future tracks when returned. Include count, concise summary, link to actual slug; show no placeholder "coming soon" card unless real public status.
- A short explanation of programme methodology and registration journey (verify identity, submit, review). A forest/lime next-cohort callout when open, otherwise link to cohort catalogue.
- Footer as F02. No sponsor logos or unconfirmed impact metrics. If community/programme/partner editorial sections added, use approved content; partnerships are not queried from leader registry.

## Roadmaps — signature experience

Layout inspired by expandable W01/W02 reference, but dynamic and database-driven. Index presents each track with editorial summary, week count, milestone count, and "Explore roadmap". Detail title + summary + published revision/date if available, link back to index. Use a track switcher backed by actual published roadmaps (stable slug links); no fake LeetCode page when not published.

- On desktop, a compact overview rail of numbered weeks grouped by actual milestone metadata, with a subtle connecting line; main expandable stacked week rows. A mini week overview is optional when count long enough to aid navigation. Do not hardcode milestone names/8+4 weeks, or assume Friday/Wednesday dates. Track filters and milestone filters derive from published fields; hide filters when unneeded.
- Each row: monospace week label, actual title/milestone, chevron, count of planned topics if provided. Expanded sage panel contains objectives, session template topics/descriptions, resource links; optional milestone/prerequisite only when represented in backend output, not an invented "what you produce/how checked" field. Real resource URL links safe and clearly external. Expanded content never includes private assignment data/hidden tests/meeting link.
- Support click/keyboard expand, optional expand/collapse all, deep link to week via hash, visible focus, anchor navigation. Active week selection indicates browsing only, never implies progress for public visitor. Use subtle transitions respecting reduced motion. On mobile rail becomes compact jump select or horizontally scrollable clearly labeled week nav; rows become single-column.
- Empty: "Roadmap not published yet" with return to index/cohorts. 404 for unknown/unpublished slug. Draft edits never visible. Use public projections, not admin revision endpoints.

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

Account pages use minimal authenticated layout without member sidebar for U-only. Application list: cohort, date, status, next action. Detail: own submitted fields, status/decision timestamp if returned, student-facing message. Pending edit and withdrawal version checked. Profile: verified personal email read-only, edit display name with version, membership status, sign-out; no role setting or arbitrary email change. Re-authentication screen reuses sign-in pattern for sensitive admin operations, returning only after fresh verification.

## Acceptance

- Both published tracks visible and interactive on desktop/mobile, content based on backend, not screenshots' sample topics. Public navigation/share links work when logged out.
- Valid verified personal registration -> pending account -> leader approval -> membership workspace. Closed registration, blocked email, duplicate, rejected/withdrawn and link expiry states verified.
- Registered student cannot access private dashboard before approval; approval status remains correct when email delivery unavailable.
- Forms/errors keyboard-accessible and consent explicit; public page source/cache contains no private data. No demo-only copy, fake counts or inert controls.
