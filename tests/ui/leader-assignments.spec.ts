import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("assignment authors and students share published work, attempts and reviews", async ({ page, context, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const [leader, student, semester, cohort, track, roadmap, revision, week, pin, session] = Array.from({ length: 10 }, () => randomUUID());
  const users = [leader, student];
  const tokens = users.map(() => randomUUID());
  const slug = `assignments-${cohort.slice(0, 8)}`;
  const root = `/admin/sessions/${session}`;
  const origin = new URL(baseURL!).origin;
  const logIn = (index: number) => context.addCookies([{ name: "authjs.session-token", url: origin, value: tokens[index] }]);
  const hidden = `Hidden fixture ${slug}`;

  async function create(title: string, kind: string) {
    await page.goto(`${root}/assignments/new`);
    await page.getByRole("textbox", { name: "Assignment title" }).fill(title);
    await page.getByLabel("Assignment type").selectOption(kind);
    await page.getByRole("spinbutton", { name: "Maximum score" }).fill("20");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page).toHaveURL(/\/admin\/assignments\/[^/]+\/revisions\/[^/]+$/);
    await page.getByRole("textbox", { name: "Assignment instructions" }).fill(`Instructions for ${title}`);
    return new URL(page.url()).pathname;
  }

  async function saveDraft() {
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  }

  async function publish() {
    await page.getByRole("button", { name: "Publish revision", exact: true }).click();
    await page.getByRole("button", { name: "Confirm publish revision" }).click();
    await expect(page).toHaveURL(/\/admin\/assignments\/[^/]+$/);
  }

  try {
    for (const [index, id] of users.entries()) {
      await db.query("insert into users (id, normalized_email, display_name, email_verified_at) values ($1, $2, $3, now())",
        [id, `${id}@example.com`, index ? "Assignment student" : "Assignment leader"]);
      await db.query("insert into club_memberships (user_id, changed_by_user_id, role) values ($1, $2, $3)",
        [id, leader, index ? "MEMBER" : "LEADER"]);
      await db.query("insert into sessions (session_token, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [tokens[index], id]);
    }
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Assignment semester', $2, current_date, current_date)", [semester, slug]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $2, $3, 'Assignment cohort', 'Test cohort', 'ACTIVE', now(),
      now() - interval '2 days', now() - interval '1 day', now(), now() + interval '1 week')`, [cohort, semester, slug]);
    await db.query("insert into cohort_enrolments (id, cohort_id, user_id, created_by_user_id) values ($1, $2, $3, $4)", [randomUUID(), cohort, student, leader]);
    await db.query("insert into tracks (id, slug, name, description, sort_order) values ($1, $2, 'Assignment track', 'Fixture', 21)", [track, slug]);
    await db.query("insert into roadmaps (id, track_id, slug, title, summary) values ($1, $2, $3, 'Assignment curriculum', 'Fixture')", [roadmap, track, slug]);
    await db.query(`insert into roadmap_revisions (id, roadmap_id, revision_number, status, title_snapshot, summary_snapshot, published_at, published_by_user_id)
      values ($1, $2, 1, 'PUBLISHED', 'Assignment curriculum', 'Fixture', now(), $3)`, [revision, roadmap, leader]);
    await db.query(`insert into roadmap_weeks (id, roadmap_revision_id, week_number, title, objectives, resources)
      values ($1, $2, 1, 'Assignments', '["Write and review"]', '[]')`, [week, revision]);
    await db.query(`insert into cohort_roadmaps (id, cohort_id, track_id, roadmap_id, roadmap_revision_id, assigned_by_user_id)
      values ($1, $2, $3, $4, $5, $6)`, [pin, cohort, track, roadmap, revision, leader]);
    await db.query(`insert into club_sessions (id, cohort_roadmap_id, roadmap_revision_id, week_id, title, description,
      status, visibility, starts_at, ends_at)
      values ($1, $2, $3, $4, 'Assignment practice', 'Fixture', 'PLANNED', 'PUBLISHED', now(), now() + interval '1 hour')`,
    [session, pin, revision, week]);

    await logIn(0);
    await page.goto(`/admin/assignments?cohort=${cohort}`);
    await page.getByRole("link", { name: "New assignment" }).click();
    await expect(page.getByRole("link", { name: "Create assignment for Assignment practice" })).toBeVisible();

    const code = await create("Practice exercise", "CODE");
    await page.getByRole("checkbox", { name: "Python" }).check();
    await page.getByRole("textbox", { name: "Python starter source" }).fill("print(input())");
    await saveDraft();
    await page.getByRole("link", { name: "Manage test cases" }).click();
    await page.getByRole("button", { name: "Add case", exact: true }).click();
    await page.getByRole("textbox", { name: "Label (optional)" }).fill("Public fixture");
    await page.getByRole("textbox", { name: "Input (stdin)" }).fill("sample");
    await page.getByRole("textbox", { name: "Expected output" }).fill("sample");
    await page.getByRole("button", { name: "Add case", exact: true }).click();
    const privateCase = page.getByRole("group", { name: "Test case 2" });
    await privateCase.getByRole("textbox", { name: "Input (stdin)" }).fill(hidden);
    await privateCase.getByRole("textbox", { name: "Expected output" }).fill(hidden);
    await privateCase.getByRole("spinbutton", { name: "Weight" }).fill("3");
    await expect(page.getByText("Total weight 4", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Save test suite" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Test suite saved." })).toBeVisible();
    await page.goto(code);
    await expect(page.getByText("Public fixture", { exact: true })).toBeVisible();
    expect(await page.content()).not.toContain(hidden);
    await expect(page.getByText(/Manual review only/)).toBeVisible();
    await publish();
    await logIn(1);
    expect((await page.goto(`${code}/tests`))?.status()).toBe(404);
    const testApi = await page.request.get(`/api/v1/admin/assignment-revisions/${code.split("/").at(-1)}/test-cases`);
    expect(testApi.status()).toBe(403);
    expect(await testApi.text()).not.toContain(hidden);

    await test.step("submit code to a leader without execution or access to hidden cases", async () => {
      const path = code.split("/revisions/")[0];
      const memberPath = path.replace("/admin/", "/app/");
      await page.goto(memberPath);
      await expect(page.getByText("Manual review only")).toBeVisible();
      expect(await page.content()).not.toContain(hidden);
      await page.getByRole("combobox", { name: "Language" }).selectOption("python");
      await page.getByRole("button", { name: "Start draft" }).click();
      await page.getByRole("button", { name: "Use plain textarea" }).click();
      const source = "name = input()\nprint(name)\n" + "\n".repeat(78) + "# <img src=x> literal text";
      await page.getByRole("textbox", { name: "Source code" }).fill(source);
      const id = new URL(page.url()).pathname.split("/").at(-1);
      const api = `/api/v1/submissions/${id}`;
      const run = await page.request.post(`${api}/runs`, { headers: { Origin: origin }, data: { mode: "SAMPLE", language: "python" } });
      expect(run.status()).toBe(503);
      expect(await run.text()).toContain("manual only");
      await page.getByRole("button", { name: "Submit for review" }).click();
      await expect(page.getByRole("dialog")).toContainText("review your code manually");
      await page.getByRole("button", { name: "Confirm submission" }).click();
      await expect(page.getByText("Awaiting manual review")).toBeVisible();
      await expect(page.getByRole("button", { name: "Use plain textarea" })).toBeEnabled();
      await page.getByRole("button", { name: "Use plain textarea" }).click();
      await expect(page.getByLabel("Source code", { exact: true })).toHaveValue(source);
      await expect(page.getByLabel("Source code", { exact: true })).not.toBeEditable();
      expect((await db.query("select id from evaluations where submission_id = $1", [id])).rows).toHaveLength(0);
      expect(await page.content()).not.toContain(hidden);

      const leaderPage = await context.newPage();
      await logIn(0);
      await leaderPage.setViewportSize({ width: 390, height: 844 });
      await leaderPage.goto(`${path}/submissions`);
      await leaderPage.getByRole("link", { name: "Review attempt 1 for Assignment student" }).click();
      await expect(leaderPage.getByText("Manual review only")).toBeVisible();
      const listing = leaderPage.getByRole("region", { name: "Numbered source code" });
      await expect(listing.locator("code").nth(1)).toHaveText("print(name)");
      const retry = await leaderPage.request.post(`/api/v1/admin/submissions/${id}/retry-evaluation`, { headers: { Origin: origin } });
      expect(retry.status()).toBe(503);
      await leaderPage.getByRole("button", { name: "Add comment on line 2", exact: true }).click();
      const comment = leaderPage.getByRole("textbox", { name: "Comment on line 2" });
      await expect(comment).toBeFocused();
      await comment.fill("Nice output.");
      await leaderPage.getByRole("button", { name: "Done", exact: true }).click();
      await leaderPage.getByRole("button", { name: "Edit comment on line 2" }).click();
      await comment.fill("Keep this output format.");
      await leaderPage.getByRole("button", { name: "Next lines" }).click();
      await expect(listing.locator("code").last()).toHaveText("# <img src=x> literal text");
      await expect(listing.locator("img")).toHaveCount(0);
      await leaderPage.getByRole("button", { name: "Add comment on line 81" }).click();
      await leaderPage.getByRole("button", { name: "Remove", exact: true }).click();
      await leaderPage.getByRole("button", { name: "Add comment on line 81" }).click();
      await leaderPage.getByRole("textbox", { name: "Comment on line 81" }).fill("This is safe as a comment.");
      const notes = "Clear solution.\nTry reading more than one name.";
      await leaderPage.getByLabel("Extra notes", { exact: true }).fill(notes);
      await leaderPage.getByLabel("Score", { exact: true }).fill("17");
      expect(await leaderPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await leaderPage.getByRole("button", { name: "Publish review" }).click();
      await expect(leaderPage.getByRole("status").filter({ hasText: "Review published" })).toBeVisible();
      await expect(leaderPage.getByText("Score 17 / 20")).toBeVisible();

      await logIn(1);
      await page.getByRole("button", { name: "Check for review" }).click();
      const evaluation = page.getByRole("region", { name: "Evaluation", exact: true });
      await expect(evaluation.getByText("Reviewed by Assignment leader")).toBeVisible();
      await expect(evaluation.locator("time")).toContainText("EAT");
      await expect(evaluation.getByText("Keep this output format.")).toBeVisible();
      await evaluation.getByLabel("Jump to comment").selectOption("81");
      await expect(evaluation.getByText("This is safe as a comment.")).toBeVisible();
      await evaluation.getByRole("tab", { name: "Extra notes" }).click();
      await expect(evaluation.getByRole("tabpanel")).toHaveText(notes);
      await expect(evaluation.getByRole("button", { name: /Add comment|Edit comment/ })).toHaveCount(0);
      const data = (await (await page.request.get(api)).json()).data;
      expect(data).toMatchObject({ sourceCode: source, status: "GRADED", finalScore: 17, reviews: [
        { type: "MANUAL", reviewerName: "Assignment leader", notes, createdAt: data.gradedAt },
      ] });

      await logIn(0);
      await leaderPage.getByRole("button", { name: "Edit review" }).click();
      const privateReason = "Correction visible only to leadership";
      await leaderPage.getByLabel("Reason for correction").fill(privateReason);
      await leaderPage.getByLabel("Score", { exact: true }).fill("19");
      await leaderPage.getByLabel("Extra notes", { exact: true }).fill("");
      await leaderPage.getByRole("button", { name: "Publish correction" }).click();
      await leaderPage.getByRole("button", { name: "Confirm correction" }).click();
      await expect(leaderPage.getByText("Score 19 / 20")).toBeVisible();
      await leaderPage.close();
      await logIn(1);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(memberPath);
      await page.getByRole("link", { name: /View review/ }).click();
      await expect(evaluation.getByRole("combobox", { name: "Review history" })).toHaveValue("0");
      await expect(evaluation.getByText("Keep this output format.")).toBeVisible();
      expect(await page.content()).not.toContain(privateReason);
      expect(await (await page.request.get(api)).text()).not.toContain(privateReason);
      await evaluation.getByRole("combobox", { name: "Review history" }).selectOption("1");
      await evaluation.getByRole("tab", { name: "Extra notes" }).click();
      await expect(evaluation.getByRole("tabpanel")).toHaveText(notes);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.goto(memberPath);
      await page.getByRole("button", { name: "Start draft" }).click();
      await expect(evaluation.getByRole("link", { name: "Review of attempt 1" })).toBeVisible();
      await expect(evaluation.getByText("Keep this output format.")).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 900 });
    });

    await logIn(0);
    const report = await create("Short reflection", "REPORT");
    await saveDraft();
    await publish();
    expect(new URL(page.url()).pathname).toBe(report.split("/revisions/")[0]);

    const project = await create("Project reflection", "PROJECT");
    await page.getByRole("checkbox", { name: "Repository URL" }).check();
    await page.getByRole("button", { name: "Add criterion" }).click();
    await page.getByRole("textbox", { name: "Criterion title" }).fill("Readability");
    await page.getByRole("textbox", { name: "Description", exact: true }).fill("Explain the key design choices.");
    await saveDraft();
    await publish();
    const assignmentPath = new URL(page.url()).pathname;
    expect(assignmentPath).toBe(project.split("/revisions/")[0]);
    const assignmentId = assignmentPath.split("/").at(-1);

    await logIn(1);
    await page.setViewportSize({ width: 390, height: 844 });
    const memberPage = await page.goto(`/app/assignments/${assignmentId}`);
    expect(memberPage?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByRole("heading", { name: "Project reflection", level: 1 })).toBeVisible();
    await expect(page.getByText("Explain the key design choices.")).toBeVisible();
    await page.getByRole("button", { name: "Start draft" }).click();
    await page.getByRole("textbox", { name: "Written response" }).fill("A real submission saved through the frontend.");
    await page.getByRole("textbox", { name: "Repository URL" }).fill("https://example.com/project");
    await page.getByRole("button", { name: "Finalize submission" }).click();
    await page.getByRole("button", { name: "Confirm submission" }).click();
    await expect(page.getByText("Awaiting review", { exact: true })).toBeVisible();
    const studentSubmission = new URL(page.url()).pathname;
    const submission = studentSubmission.split("/").at(-1);
    expect((await page.goto(`/admin/submissions/${submission}`))?.status()).toBe(404);

    await logIn(0);
    await page.goto(`${assignmentPath}/submissions`);
    await page.getByRole("link", { name: "Review attempt 1 for Assignment student" }).click();
    await expect(page.getByText("A real submission saved through the frontend.")).toBeVisible();
    const workTab = page.getByRole("tab", { name: "Work" });
    await workTab.focus();
    await workTab.press("ArrowRight");
    const reviewTab = page.getByRole("tab", { name: "Review" });
    await expect(reviewTab).toBeFocused();
    await reviewTab.press("Enter");
    await expect(reviewTab).toHaveAttribute("aria-selected", "true");
    const score = page.getByRole("spinbutton", { name: "Score", exact: true });
    await score.fill("18");
    await page.getByRole("textbox", { name: "Feedback" }).fill("Clear and reproducible.");
    await context.setOffline(true);
    try {
      await page.getByRole("button", { name: "Save review" }).click();
      await expect(page.getByRole("alert").filter({ hasText: "The request could not be confirmed" })).toBeVisible();
      await expect(score).toHaveValue("18");
      expect((await db.query("select final_score from submissions where id = $1", [submission])).rows[0].final_score).toBeNull();
    } finally {
      await context.setOffline(false);
    }
    await db.query("update submissions set version = version + 1 where id = $1", [submission]);
    await page.getByRole("button", { name: "Save review" }).click();
    await page.getByRole("button", { name: "Compare latest grade" }).click();
    await expect(score).toHaveValue("18");
    await page.getByRole("button", { name: "Save review" }).click();
    await expect(page.getByText("Score 18 / 20")).toBeVisible();
    await score.fill("19");
    await page.getByRole("textbox", { name: "Reason for correction" }).fill("Awarded a point for reproducibility.");
    await page.getByRole("button", { name: "Save review" }).click();
    await page.getByRole("button", { name: "Confirm correction" }).click();
    await expect(page.getByText("Score 19 / 20")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto(assignmentPath);
    await expect(page.getByText("Final attempts exist.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create revision draft" })).toHaveCount(0);

    await logIn(1);
    await page.goto(studentSubmission);
    await expect(page.getByText("Score 19 / 20")).toBeVisible();
    await expect(page.getByText("Clear and reproducible.")).toBeVisible();
    const stored = await page.request.get(`/api/v1/submissions/${submission}`);
    expect(stored.headers()["cache-control"]).toBe("private, no-store");
    expect((await stored.json()).data).toMatchObject({ status: "GRADED", finalScore: 19, attemptNumber: 1 });
    await page.goto(`/app/cohorts/${cohort}/progress`);
    await expect(page.getByText("2 of 3 assignments submitted")).toBeVisible();
  } finally {
    try {
      const attempts = "select s.id from submissions s join assignments a on a.id = s.assignment_id where a.session_id = $1";
      await db.query(`delete from submission_reviews where submission_id in (${attempts})`, [session]);
      await db.query(`delete from submissions where id in (${attempts})`, [session]);
      await db.query("delete from audit_events where actor_user_id = any($1::uuid[])", [users]);
      await db.query("delete from idempotency_records where actor_key = any($1::text[])", [users]);
      await db.query(`delete from evaluation_test_cases where assignment_revision_id in (
        select r.id from assignment_revisions r join assignments a on a.id = r.assignment_id where a.session_id = $1)`, [session]);
      await db.query("update assignments set current_revision_id = null where session_id = $1", [session]);
      await db.query("delete from assignment_revisions where assignment_id in (select id from assignments where session_id = $1)", [session]);
      await db.query("delete from assignments where session_id = $1", [session]);
      await db.query("delete from club_sessions where id = $1", [session]);
      await db.query("delete from cohort_roadmaps where id = $1", [pin]);
      await db.query("delete from roadmap_weeks where id = $1", [week]);
      await db.query("delete from roadmap_revisions where id = $1", [revision]);
      await db.query("delete from roadmaps where id = $1", [roadmap]);
      await db.query("delete from tracks where id = $1", [track]);
      await db.query("delete from cohort_enrolments where cohort_id = $1", [cohort]);
      await db.query("delete from cohorts where id = $1", [cohort]);
      await db.query("delete from semesters where id = $1", [semester]);
      await db.query("delete from sessions where user_id = any($1::uuid[])", [users]);
      await db.query("delete from club_memberships where user_id = any($1::uuid[])", [users]);
      await db.query("delete from users where id = any($1::uuid[])", [users]);
    } finally {
      await db.end();
    }
  }
});
