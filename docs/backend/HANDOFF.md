# ClubIQ backend handoff

Phases 01–08 are implemented and verified locally. Phase 09 has local release checks and a migration workflow. Hosted acceptance remains pending. See the [frontend implementation log](../frontend/IMPLEMENTATION.md) for public pages and active frontend work.

## Backend status

The implementation is on `neil/overhaul/base`. [The implementation log](IMPLEMENTATION.md) records migrations and verification by phase. [The route catalogue](../ROUTES.md) lists the implemented product APIs. [The local guide](LOCAL.md) covers Docker, first-leader bootstrap, and provider configuration.

The checked-in migrations from `0000_foundation` through `0008_partnerships` initialize a fresh PostgreSQL database. The rollout creates accounts and club data through the new app. Google, GitHub, Resend, Blob and evaluator transport paths have deterministic local verification where applicable. The local stack serves the standalone app on port 3000 and PostgreSQL on port 5434. The development preview serves the frontend on port 3100.

The staged public catalogue and navigation work, its staged tests and docs, and the untracked reference screenshots were carried forward separately from backend commits.

## Hosted release work

- Select the App Factory Vercel project, staging domain and Neon staging database. Apply the reviewed migration workflow using the direct database connection and configure the application with the pooled connection.
- Verify live Google and GitHub sign-in, Resend delivery, the approved privacy notice, and the scheduler bearer secret and cadence.
- Provision the private Blob store and approve an isolated scanner. Verify upload callbacks, quarantine, scan and authorized downloads before setting `FILE_UPLOADS_ENABLED=true`.
- Select and verify a managed private Judge0-compatible evaluator and configure the language IDs. Exercise resource limits and network isolation before enabling CODE evaluation.
- Verify CDN hits and purges for public roadmaps, review private response headers, and perform hosted database and Blob backup recovery checks. Record the settings and measured results in the [release spec](09-operations.md).
