# Phase 02 — Authentication and club membership

**Depends on:** 01.  
**Owns:** identities, profile, role, club membership, invites, access revocation and transactional email.  
**Work packages:** 02a identity/provider checks; 02b membership and admin operations; 02c mail and tests.

## Authentication and personal email

Use Auth.js, Drizzle adapter and database sessions. Providers: Google, GitHub, and Resend email magic links. Passwordless email is the proposed default; no password database or other social providers. Auth.js state/PKCE/CSRF protections must remain enabled. Session cookies HttpOnly, Secure in production, appropriate SameSite; no session secrets in browser-accessible storage. Initial session expiry 7 days, configurable. Maintain server-side authenticated_at for the current session; sensitive mutations require reauthentication within 15 minutes, via a fresh provider authentication or verified email magic link, not merely refreshing a cookie. A failed step-up leaves the mutation unapplied.

- Normalize email by trimming and lowercasing, preserving plus tags and dots. Unique canonical email. Never silently merge addresses.
- Require a verified personal email at account creation and sign-in; validate server-side for all providers. Block configured university domain(s), starting with `usiu.ac.ke` and its subdomains; confirm official USIU domain list before launch and support additional exact/suffix domain rules. Do not claim arbitrary institutional domains can be detected automatically. Registration additionally requires personal-email attestation.
- Google: require a verified email claim and personal-domain policy. GitHub: request only necessary email/profile scopes, obtain verified primary email from authenticated email endpoint (not unverified public profile email); deny when unavailable or institution-blocked.
- Auth.js email provider sends expiring one-use magic links via Resend. Use provider's secure token storage/verification, not a plaintext custom token. Configure 15-minute link lifetime and safe callback allowlist (relative app paths only).
- Account linking: provider account IDs are unique. Keep automatic dangerous same-email linking disabled. If another identity already uses that email, prompt user to sign in by an existing method, then link the provider with fresh authentication and verified matching canonical email. If explicit linking is not implemented in V1, reject the link attempt and document the supported sign-in path. Never link on name or unverified email. No arbitrary client-set email changes in V1.
- Provider callback validation must run before creating/attaching identity and before issuing session; avoid leaving unverified access on a failed callback. Require verified canonical personal email in protected service guards.
- An authenticated person is a U identity, not automatically a club member. A deactivated or removed membership cannot be reactivated by logging in. Club admission or explicit leader invite is required.
- Sign-in and application link requests are rate-limited (starter 3 sends/address/hour, 10/IP/hour, adjustable); generic responses prevent email enumeration. Do not use an applicant's sign-in method as a proxy for leader approval.

## Data

Auth.js adapter tables: users, accounts, sessions, verification_tokens. Use adapter-compatible schema, with unique provider/account ID and email constraints. Extend users with display_name, normalized_email, email_verified_at (map to adapter verified field; one source of verification truth) and disabled_at nullable. Persist no unnecessary OAuth access/refresh tokens; if adapter requires them, minimize scopes, protect and redact.

| Table | Fields beyond shared columns |
|---|---|
| club_memberships | user_id unique FK, role MEMBER or LEADER, status ACTIVE / SUSPENDED / REMOVED, joined_at, changed_by_user_id, removed_at nullable |
| member_invites | email_normalized, expires_at, token_hash unique, status PENDING / ACCEPTED / REVOKED / EXPIRED, invited_by_user_id, accepted_by_user_id nullable, accepted_at nullable |
| email_deliveries | id, kind, recipient_user_id nullable, recipient_email (protected), dedupe_key unique, provider_message_id nullable, state QUEUED / SENDING / SENT / FAILED / DEFERRED, attempts, next_attempt_at nullable, last_error_code nullable, created_at, updated_at |

Invites allow explicitly adding club members before or outside cohort admissions. Leaders invite MEMBER by default; promoting an existing verified active member is a separate authorized mutation. One unexpired pending invite per email, transactionally enforced. Use random high-entropy invite token, store only hash in invite table; keep delivery secrets encrypted or generate a fresh token for retried sends; redact URLs from logs. Default invite TTL 7 days. Acceptance requires the same verified canonical email and a valid unexpired token; do not silently restore removed members through old invites.

## Member administration rules

- Leader can list/search all active and former members with email and enrolment summary (after 03); regular member directory returns only active member ID, name, role and optional avatar, not email/invite/application/contract details.
- U can edit own display name; cannot assign role or enrolment.
- Leader can activate invited members, suspend, remove, restore or change MEMBER/LEADER role. Adding a club member does not grant cohort access.
- Suspension/removal immediately blocks privileged reads/writes even with a previously issued session; revoke existing sessions. In 03, a club removal also withdraws active cohort enrolments transactionally. Suspension blocks while suspended but keeps enrolments intact; restoration does not recreate withdrawn enrolments.
- Do not disable sign-in for a removed membership unless identity independently disabled; re-application is visible to leaders and requires explicit review. Reject any approval for suspended/removed members until leader explicitly restores them.
- Require recent authentication for granting/revoking leadership, suspension/removal and contract access changes. Audit actor, target, old/new role/status. Never change user role from arbitrary PATCH on profile.
- Last active leader cannot be demoted, removed or suspended. Serialize leadership mutations with PostgreSQL transaction-level advisory lock or a singleton row lock and verify remaining count inside transaction. Initial leader created once with a documented CLI against an already-verified personal identity (requires explicit user ID and an empty active-leader set); no public bootstrap route, default password or hardcoded leader email. Re-running bootstrap cannot create unauthorized leaders.
- No irreversible hard delete from normal administration. History retained according to deployment/privacy policy (09).

## Email delivery rules

Resend replaces SMTP2GO. Use verified sender domain, DKIM/SPF setup and restricted API key. Auth magic-link email is sent immediately with generic rate-limit/deferred behavior; never enqueue a link that may expire before sending. Provider failure must not report successful sign-in.

Admission decisions, invitations and optional digest notifications use durable outbox + email_deliveries; send with a stable idempotency key. Prevent duplicate logical emails, account for provider idempotency windows and retain provider message ID; if send times out ambiguously beyond safe retry window, mark for reconciliation. Honour 429 and quota exhaustion: defer nonessential messages, reserve capacity for sign-in, do not roll back approval when email fails. In-app status is authoritative.

Configure day/month budgets consistent with actual provider plan; free tier reference 100/day, 3,000/month. Initial local soft budgets 80/day for non-auth traffic and 20/day reserved for auth, aggregate daily maximum 100; enforce atomically across instances and respect the monthly budget. Count actual reserved send attempts conservatively; reconcile delivery records/provider usage. Resend may reject traffic despite local counters if the account has other senders. No automatic bulk promotional mail.

## Routes

Product routes below relative to /api/v1; GET/POST /api/auth/* are Auth.js-controlled.

| Method | Path | Access | Request / result |
|---|---|---|---|
| GET | /me | U | Own user, membership state/role, eligible enrolments (after 03), pending application summary |
| PATCH | /me | U | displayName, version; own profile only |
| GET | /members | M | Active directory; L may filter role/status/search, gets admin DTO |
| GET | /members/:userId | M | Directory DTO; L admin DTO, inactive records leader-only |
| POST | /admin/member-invites | L | email; 201 invite metadata, not token |
| GET | /admin/member-invites | L | Filter status/email; paginated |
| POST | /admin/member-invites/:id/revoke | L | version; 200 revoked |
| POST | /member-invites/accept | U | token; 200 accepted membership |
| PATCH | /admin/members/:userId/role | L | role, version; audit + last-leader rule |
| PATCH | /admin/members/:userId/status | L | status, version; audit + revoke sessions if needed |

The backend uses a newly verified Resend link for step-up. OAuth grants establish the identity session, and a provider’s existing SSO session alone does not count as fresh proof. OAuth account linking is disabled in V1. Sign in using the original provider or request a magic link to the identity's existing canonical personal address. A repeat sign-in does not change the stored address.

Normal members have no route for viewing another member's email, scores or applications. Invite links point to an app-controlled accept path and must not expose token to analytics/referrers.

## Acceptance criteria

- Google/GitHub verified personal emails and email-link sign-in work; unverified/missing or USIU email fails with actionable message, including direct OAuth paths.
- Two providers cannot hijack/merge identities; repeat login does not create duplicate identities or privileges.
- Applicant login yields no member directory, admin data or cohort access.
- Invite acceptance verified-email mismatch, replay, expiry and revocation fail. Last leader invariant survives concurrent mutations.
- Removed/suspended member with a stale cookie is denied protected access. Ordinary member cannot promote self or acquire private emails through detail endpoint.
- Sign-in messages are capped; retrying an invitation cannot create duplicate membership or send unlimited email. Mock Resend in CI.
