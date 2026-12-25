# Run the ClubIQ backend

The app lives at the repository root. It uses Node.js 24, npm, and PostgreSQL 17. The Compose project publishes the app on port 3000 and PostgreSQL on port 5434, both on loopback.

## Docker

The commands below use the provider settings in `.env.local`. Keep passing the file on subsequent starts, including rebuilds. If you have no provider settings yet, omit `--env-file .env.local` for a database and application with external sign-in disabled. Running Compose without the file can replace a working app container with one that has no providers.


```sh
docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait
curl --fail http://localhost:3000/api/v1/health
```

Compose starts PostgreSQL, runs the checked-in migrations in a one-shot container, then starts the standalone Next.js image as the `node` user. Open `http://localhost:3000/` for the ClubIQ landing page. The app image receives its configuration at runtime. Its health endpoint checks liveness. An authorized request to the jobs endpoint also exercises the runtime database connection.

```sh
docker compose -f compose.overhaul.yaml run --rm migrate
docker compose -f compose.overhaul.yaml down
```

The first command reapplies any pending migrations. The second stops the local stack and keeps its database volume. Override the ports with `CLUBIQ_APP_PORT` and `CLUBIQ_DB_PORT` if needed. Compose's built-in credentials are for this local stack.

To run the frontend in development mode alongside the production-mode app, enable the preview profile.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml --profile preview up --build --wait
```

Open `http://localhost:3100/`. The preview uses the local Compose database. Run `npm run demo:seed` once to prepare the [Demo mode switch](../frontend/LOCAL-DEMO.md). Set `CLUBIQ_LOCAL_DEMO=0` when starting the preview to disable it. Set `CLUBIQ_PREVIEW_PORT` if port 3100 is occupied. Include `--profile preview` when bringing down both services.

## Run the checks

For persistent fictional accounts and seeded browser workspaces, see the [local test account guide](../frontend/LOCAL-DEMO.md).

With Compose running, use the following commands.

```sh
npm ci
npm run lint
npm run typecheck
npm run db:check
npm test
TEST_DATABASE_URL=postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq npm run test:integration
TEST_DATABASE_URL=postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq TEST_APP_URL=http://127.0.0.1:3000 TEST_JOBS_SECRET=clubiq-local-only-jobs-secret-000000000 npm run test:api
npm run build
```

Browser checks use the local PostgreSQL stack for disposable catalogue, admissions, member learning, and leadership fixtures. For a Compose app, set `PLAYWRIGHT_BASE_URL` to its canonical `APP_URL` (`http://localhost:3100` for preview or `http://localhost:3000` for standalone). Start the test app with `PRIVACY_NOTICE_VERSION=browser-fixture` and `PRIVACY_NOTICE_TEXT='Automated browser test fixture.'` to enable consent in the admissions tests. The browser tests accept the same `TEST_DATABASE_URL` as the API and integration checks.

The integration suite requires a test PostgreSQL role with `CREATEDB`. It creates a disposable database, exercises fresh and repeated migrations, then drops the database it created. The HTTP suite targets a production-mode application with a migrated database, as started by Compose.

For a host development server, start just the `db` Compose service, use [the environment template](../../.env.example) to set `APP_URL`, the local PostgreSQL URLs, and `JOBS_SECRET` in `.env.local`, then run `npm run db:migrate` and `npm run dev`. Use the loopback database address from the integration example for both URLs locally. Stop the Compose app first if you want to reuse port 3000.

## Sign-in and first leader

- ClubIQ serves sign-in at `/sign-in` and Auth.js handles sessions and provider callbacks under `/api/auth/*`. Configure Google and GitHub OAuth app credentials for the canonical `APP_URL` and register `/api/auth/callback/google` and `/api/auth/callback/github`.
- To use the provider settings from `.env.local` with the local Docker app, run `docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait` and open `http://localhost:3000`. Verify that `/api/auth/providers` lists `google`, `github` and `resend`. For a rejected send, the local app logs the provider status, error code and any recognized diagnostic category. The Resend request log has the full provider diagnosis.
- Set a unique `AUTH_SECRET` per deployment. Configure `RESEND_API_KEY` and `EMAIL_FROM` to enable email links. Compose accepts provider variables from the environment or an explicit `--env-file`. Use the local PostgreSQL DSNs from this guide when doing host-based development.
- Sign in before bootstrapping. Identify the verified account by its UUID in the intended database, confirm the direct connection points to that database, and run `npm run db:bootstrap-leader -- <verified-user-uuid>`. The CLI accepts one identity and records the bootstrap in the audit log. Sign in with a fresh email link before making sensitive membership changes.
- Invitations open `/invite/accept`. The page reads and clears the URL fragment and keeps the one-use token in memory until the verified recipient submits it. Signed-out recipients can sign in in another tab and return to the invitation.
- Set `PRIVACY_NOTICE_TEXT` to the approved notice displayed at `/privacy` and `PRIVACY_NOTICE_VERSION` to its version before opening registration. New submissions through the frontend require both values.
- Mail usage counts reserved send attempts in UTC. Invitation delivery uses the same logical Resend idempotency key for retries. Review failed records with `RECONCILE_REQUIRED` against provider activity before retrying manually. Rotate the secret with pending deliveries accounted for because encrypted invite tokens use a key derived from it.

## Private uploads and exports

Uploads stay disabled until `FILE_UPLOADS_ENABLED=true`, `BLOB_READ_WRITE_TOKEN`, and the approved scan service are configured. Use a private Blob store dedicated to the environment. The signed callback uses the canonical `APP_URL` and needs to be reachable by Vercel. The production scanner adapter posts the bounded bytes to `FILE_SCAN_URL` with `FILE_SCAN_TOKEN` and accepts HTTP 200 JSON with a `verdict` of `clean` or `infected`. Only an approved isolated endpoint should receive the selected files. The job drain must run for scanning and orphan cleanup.

PDF rendering uses the bundled Noto Sans font. The HTTP checks verify that the standalone image includes it and can render a report. [Vercel private Blob documentation](https://vercel.com/docs/vercel-blob/private-storage)

## Code evaluation

The Judge0-compatible adapter sends bounded requests to the configured private service and polls for results. Configure the allowlisted host, API credential and language IDs in the staging environment, then verify the worker’s isolation and runtime limits before enabling CODE publication. Use the checked-in PostgreSQL tests for deterministic runs with a mocked provider. [Judge0 API documentation](https://ce.judge0.com/docs)

## Staging on Vercel

- Use the repository root as the project's Root Directory and the Next.js preset. Set `APP_URL` to the canonical HTTPS staging origin.
- Set `DATABASE_URL` to the pooled URL for a fresh Neon staging database. Keep `DATABASE_URL_UNPOOLED` in the reviewed migration job or release environment and run `npm run db:migrate` there to initialize the schema before application smoke tests. Use TLS with `sslmode=verify-full` for Neon connections. Configure the runtime role's server-side statement timeout below the application's seven-second query deadline. [Neon and Drizzle connectivity](https://neon.com/docs/guides/drizzle) and [pooling settings](https://neon.com/docs/connect/connection-pooling)
- To test scheduled job dispatch, configure a Vercel Schedules path target to POST to `/api/v1/internal/jobs/drain` and set a random `CRON_SECRET` of at least 32 characters in that Vercel environment. Vercel sends it in the `Authorization` header as a bearer token. ClubIQ checks the token before dispatching queued jobs. For a standalone caller, use `JOBS_SECRET` as the bearer token instead. Set one of these variables per environment. Deployment protection, if enabled, also needs to permit the schedule and authorized smoke tests. Final cadence depends on the selected staging plan and job workloads. [Schedule configuration](https://vercel.com/docs/schedules/configuration) and [path target authentication](https://vercel.com/docs/schedules/handle-runs)
