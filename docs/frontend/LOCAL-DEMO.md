# Local test accounts

## Switch roles during UI review

The [development app](http://localhost:3100/) has a **Demo mode** switch above the header. Turn it on to open the **Member** workspace. Select **Assignments → Count distinct values** to see the coding exercise. Choose **Leader** for administration.

Choose **Regular** to review the restricted member portal. Its three destinations are **Overview**, **Account settings** and **My applications**. The overview follows the published Friday Studio intake. An application for a different demo cohort stays in My applications. To check the leader's member view, choose **Leader → Account → Member workspace**, then open **Account settings**.

Turn the switch off to return home. Your normal login remains available if it is still valid. Switching roles revokes the previous demo session. Signing out while in demo mode also exits the preview. Demo sessions last up to eight hours, use separate browser cookies for each port and do not satisfy recent verification requirements. The local database retains changes to practice records.

For a fresh setup, install dependencies and start the Compose preview from the repository root. Seed the fictional accounts once.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml --profile preview up --build --wait
npm run demo:seed
```

For live source edits, `npm run demo` seeds the accounts and runs Next.js on [127.0.0.1:3200](http://127.0.0.1:3200/) against the same local database. A normal `npm run dev` also shows the switch when `APP_URL` matches the local browser origin and `DATABASE_URL` points to the local ClubIQ Compose database on port 5434. Use one host Next.js development process per checkout.

Set `CLUBIQ_LOCAL_DEMO=0` at startup to hide the switch and disable its endpoint for real sign-in checks. Hosted databases and Vercel are excluded. The production build on port 3000 excludes the route and toolbar. The role endpoint accepts only same-origin form submissions for the three seeded roles or an exit.

## Try manual code review

Use **Member → Assignments → Find the first duplicate → Attempt 1**. Below the read-only editor, use **Reviewed code** to see line comments and **Extra notes** to read the overall feedback. Both views show the leader’s name, score and review time in EAT.

Switch to **Leader → Assignments → Find the first duplicate → Submissions**. Open **Review** for attempt 2. Select **+** beside a line, enter feedback and a score, then choose **Publish review**. Switch back to Member and open attempt 2 to see the published evaluation. Changes persist in the local database. The example uses fictional accounts.

On an existing demo database, run migrations and use <code>npm run demo:seed -- --reviews-only</code> to add this exercise once without refreshing login files or modifying existing drafts.

[Student view](ui-screenshots/manual-review/member-desktop.png) · [Extra notes](ui-screenshots/manual-review/notes-mobile.png) · [Leader view](ui-screenshots/manual-review/leader-desktop.png)

## Separate browser profiles

From the repository root, start ClubIQ and seed the test accounts in the local PostgreSQL database. Open ClubIQ at `http://localhost:3000`.

```sh
docker compose --env-file .env.local -f compose.overhaul.yaml up --build --wait
npm run demo:seed
```

Run `npm run programme:import -- --local-test-leader` to add Spring 2027 and its timetable to a fresh local database alongside the practice fixtures. [Programme implementation and visual review](PROGRAMME-IMPLEMENTATION.md)

The seed creates Software Studio, a future intake and a completed cohort, with published curriculum and learning work, an admissions queue, a report draft and a fictional partner contract. The practice cohorts start with registration disabled. The seed preserves existing records on repeated runs and writes new seven-day browser credentials to `.clubiq-demo/`. The Compose volume keeps the records between restarts.

| Role | Email | Browser credential | Landing page |
| --- | --- | --- | --- |
| Regular | `regular@clubiq.example.test` | `.clubiq-demo/regular.json` | `/app` (restricted) |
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
