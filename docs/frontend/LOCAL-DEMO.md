# Local test accounts

From the repository root, start ClubIQ and seed the test accounts in the local PostgreSQL database. Open ClubIQ at `http://localhost:3000`.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait
npm run demo:seed
```

Run `npm run programme:import -- --local-test-leader` to add Spring 2027 and its timetable to a fresh local database alongside the practice fixtures. [Programme implementation and visual review](PROGRAMME-IMPLEMENTATION.md)

The seed creates Software Studio, a future intake and a completed cohort, with published curriculum and learning work, an admissions queue, a report draft and a fictional partner contract. The practice cohorts start with registration disabled. The seed preserves existing records on repeated runs and writes new seven-day browser credentials to `.clubiq-demo/`. The Compose volume keeps the records between restarts.

| Role | Email | Browser credential | Landing page |
| --- | --- | --- | --- |
| Regular | `regular@clubiq.example.test` | `.clubiq-demo/regular.json` | `/account/applications` |
| Member | `member@clubiq.example.test` | `.clubiq-demo/member.json` | `/app` |
| Leader | `leader@clubiq.example.test` | `.clubiq-demo/leader.json` | `/admin` |

Open each role in its own Chromium window with Playwright.

```sh
npx playwright open --load-storage=.clubiq-demo/regular.json 'http://localhost:3000/account?entry=signin'
npx playwright open --load-storage=.clubiq-demo/member.json 'http://localhost:3000/account?entry=signin'
npx playwright open --load-storage=.clubiq-demo/leader.json 'http://localhost:3000/account?entry=signin'
```

If Chromium reports missing shared libraries, install its Playwright runtime dependencies. In the current WSL environment the browser checks used the existing libraries with `LD_LIBRARY_PATH=/tmp/clubiq-playwright.5VOQVW/usr/lib/x86_64-linux-gnu` before the launch command.

Use `localhost` as shown above so the browser sends the session cookie. Each credential file has owner-only permissions. Keep the files private. If a session expires or you sign out, rerun `npm run demo:seed` and open a new window.

The initializer writes ordinary Auth.js session rows only to the local Compose database. It rejects `NODE_ENV=production` and is excluded from the runtime image. The app applies its normal identity, membership and enrolment guards to these fictional accounts.

[Frontend acceptance evidence](FRONTEND-AUDIT.md)
