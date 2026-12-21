# ClubIQ

ClubIQ is App Factory's platform for managing members, admissions, learning programmes, assignments, and reports. The overhaul uses one Next.js application for the API and future frontend, with PostgreSQL for persistence and Vercel for hosting.

## Get started

Start the application and PostgreSQL with Docker Compose.

```sh
docker compose -f compose.overhaul.yaml up --build --wait
curl --fail http://localhost:3000/api/v1/health
```

The migration service applies the checked-in SQL before the application starts. See the [local development guide](docs/backend/LOCAL.md) for environment setup, testing, and staging.

## Project resources

- [Backend specification](docs/backend/README.md)
- [Frontend specification](docs/frontend/README.md)
- [Frontend-to-backend route map](docs/ROUTES.md)
- [Backend implementation status](docs/backend/IMPLEMENTATION.md)
- [Frontend implementation status and local gallery](docs/frontend/IMPLEMENTATION.md)
- [Contributing to ClubIQ](CONTRIBUTING.md)
- [MIT license](LICENSE)
