# Contributing to ClubIQ

Keep contributions focused, tested, and easy to review. Follow the [code of conduct](CODE_OF_CONDUCT.md).

## Development

Use the [local development guide](docs/backend/LOCAL.md) to start PostgreSQL and Next.js, apply migrations, and run checks. The [backend specification](docs/backend/README.md) defines the API and domain contracts. Record completed phases and test results in the [implementation log](docs/backend/IMPLEMENTATION.md).

The foundation lives on `neil/overhaul/base`. After the overhaul, use `neil/overhaul/<name>` for each feature or fix.

## Pull requests

Explain what changed, why it changed, and how you tested it. Describe the impact of changes to authentication, permissions, the database, or production behavior.

- Run lint, type checking, the applicable tests, and the production build.
- Check in forward migrations for schema changes and test them on an isolated PostgreSQL database.
- Update documentation when changing routes, request or response bodies, environment variables, setup commands, or deployment behavior.
- Keep secrets out of commits, examples, and test output. If a secret is committed by mistake, report it immediately and rotate the secret.

When reporting a bug, include the steps to reproduce, expected and actual behavior, environment details, and redacted logs or API responses.
