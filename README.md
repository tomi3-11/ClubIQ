# ClubIQ

ClubIQ is App Factory's platform for managing members, admissions, learning programmes, assignments, and reports. The overhaul uses one Next.js application for the API and frontend, with PostgreSQL for persistence and Vercel for hosting.

## Get started

For local sign-in, configure the providers in `.env.local` as described in the [local development guide](docs/backend/LOCAL.md). Pass that file to Compose on each startup so the app receives the provider settings. A plain Compose launch without those settings leaves sign-in unavailable.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait
curl --fail http://localhost:3000/api/v1/health
```

The migration service applies the checked-in SQL before the application starts. See the [local development guide](docs/backend/LOCAL.md) for environment setup, testing, and staging.

Use the [development preview](docs/frontend/LOCAL-DEMO.md) to switch between Regular, Member and Leader without a live login. Turn **Demo mode** on to start as a member and off to return to your normal session.

## Project resources

- [Backend specification](docs/backend/README.md)
- [Frontend specification](docs/frontend/README.md)
- [Frontend-to-backend route map](docs/ROUTES.md)
- [Backend implementation status](docs/backend/IMPLEMENTATION.md)
- [Frontend implementation status](docs/frontend/IMPLEMENTATION.md)
- [Contributing to ClubIQ](CONTRIBUTING.md)
- [MIT license](LICENSE)
