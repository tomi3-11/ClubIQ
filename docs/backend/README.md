# ClubIQ — backend specification

**Version:** 1.0 (proposed)  
**Date:** 21 December 2026  
**Product:** App Factory, USIU-Africa  
**Scope:** Backend, data model, API contracts, authorization and implementation sequence. UI design is deliberately excluded.

## 1. Product objective

ClubIQ is App Factory's unified club-management, learning and reporting platform. It should serve successive cohorts without requiring a new application or schema for each semester.

- Leaders manage members, admissions, programmes, sessions, assignments, reports, partners and contracts.
- Students apply using personal email addresses, await approval, then access the learning material and assignments for their enrolled cohorts.
- Anyone can browse published roadmaps, including the LeetCode track and App Factory's Friday technical/project track, and apply to an open cohort.
- Students submit written reports and code, run sample solutions and receive automated grading where appropriate.
- Historical cohorts, submissions and reports remain available to authorized users after a semester ends.

## 2. Architecture decision

One Next.js App Router application on Vercel, with TypeScript, PostgreSQL and modular server-side domain services. No separate FastAPI or NestJS application.

External managed dependencies: Neon PostgreSQL, Resend for transactional email, Vercel private Blob storage and an isolated code evaluation provider (Judge0-compatible). These are dependencies, not separate ClubIQ applications. Code execution must never take place inside the ClubIQ process or share its credentials, database or network trust.

The Vercel deployment contains the future frontend, REST endpoints, authentication, background job orchestration and report generation. The system must not depend on local persistent disk, process memory or long-running workers.

## 3. Build in small vertical slices

Read this index and [01-foundation.md](01-foundation.md) before any work. Each document owns its domain schema, routes and acceptance tests. Dependencies are contracts, not instructions to implement later phases prematurely.

| Phase | Specification | Depends on | Deliverable |
|---|---|---|---|
| 01 | [Foundation and shared contracts](01-foundation.md) | — | Buildable app, DB, API conventions, authorization interfaces |
| 02 | [Authentication and club membership](02-identity-members.md) | 01 | Verified identity, scoped accounts, leader/member management |
| 03 | [Cohort registration and admissions](03-admissions.md) | 01–02 | Public applications, leader approval, enrolment and email |
| 04 | [Roadmaps and sessions](04-roadmaps-sessions.md) | 03 | Reusable programme tracks, public published roadmaps, session schedule |
| 05 | [Files, reports and attendance](05-reports-files.md) | 04 | Private files, editorial reports, PDF/Markdown export, attendance |
| 06 | [Assignments and submissions](06-assignments.md) | 04–05 | Weekly work, written reports, code drafts, manual reviews |
| 07 | [Automated evaluation](07-evaluation.md) | 06 | Safe async runs and grading, retry/reconciliation |
| 08 | [Partners and contracts](08-partners-contracts.md) | 02, 05 | Leader-only relationship registry and private documents |
| 09 | [Deployment, security and release](09-operations.md) | 01–08 | Production-ready integration, migrations, monitoring and release checks |

Implement 01–04 first. 05–07 form the learning/reporting slice. 08 is intentionally small and can be scheduled after 05. Apply security/testing requirements from 09 throughout, not only at release.

## 4. How to use these docs with a coding agent

Keep the entire folder in the repository at `docs/backend/`. Start a fresh agent task for each phase; do **not** concatenate all nine specs into one prompt. See [local setup and testing](LOCAL.md) for the running application.

Example:

> Implement Phase 03 only. Read docs/backend/README.md, 01-foundation.md and 03-admissions.md. Inspect the already-implemented identity and membership interfaces and read only the relevant sections of 02-identity-members.md and 09-operations.md. Follow repository AGENTS.md. Before coding, identify existing schema, migration and test conventions. Do not implement UI or future phases. Implement the migration, domain services, endpoints and tests. Run lint, typecheck, tests and build. Update docs/backend/IMPLEMENTATION.md with actual results, migration names, changed interfaces and blockers. Stop when this phase's acceptance criteria pass.

Use the same prompt pattern for each phase. If a phase is too large, ask for its first named work package only and check the corresponding acceptance criteria. Review diffs between tasks. Commit each working slice independently and start the next from that commit. A fresh chat with the index, relevant phase spec and implementation log is enough context; the repository is the source of truth for existing code.

## 5. Decisions and scope boundaries

Agreed: single Next.js deployment; SQL; Google and GitHub OAuth; personal email registration; leader-managed admissions; Resend; two public roadmap tracks; isolated evaluation.

The overhaul starts with a fresh PostgreSQL database. Apply the versioned schema, then create users and club records through the new application.

Proposed defaults to confirm (do not quietly expand scope):
- Passwordless email magic links, not passwords. OAuth providers are only Google and GitHub. Successful authentication does not authorize student access.
- Neon, Drizzle, private Vercel Blob, Tiptap document JSON, Monaco (future UI), and Judge0-compatible evaluation. Managed evaluator and exact hosting plans must be selected before production.
- One global club leadership role, cohort enrolment for student access, former members lose private access; no separate system-admin role.
- Applicants submit display name, programme of study, year of study (optional), motivation and contact email; do not collect student IDs, phone numbers, IDs or demographics by default.
- Reports default to internal visibility. Members see published reports scoped to their cohorts or explicitly club-wide reports; leaders may export reports. Roadmaps alone are public by default.
- V1 file uploads: PDF documents and JPEG/PNG report images only; support more formats after a security review.
- Code assignments use standard input/output and deterministic tests, not open internet or arbitrary repository execution. Friday projects may use file submissions, repo links and manual reviews where appropriate.
- No payments, chat/social feed, AI grading, live collaboration, plagiarism detection, contract signing, multi-club tenancy or visual design in this specification.

## 6. Definition of done

A phase is done only when its migrations are reproducible; the API and permissions are implemented and tested; invalid or cross-cohort access is rejected; server secrets never reach clients; documentation describes what was actually built; and the application still builds. Mock external dependencies for local and CI tests, but do not ship a mock evaluator that claims students passed real tests.

If an implementation choice conflicts with the agreed scope, document the decision before changing the contract. Review any destructive schema change against the data in that environment.
