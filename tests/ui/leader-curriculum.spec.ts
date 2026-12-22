import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("leaders publish, pin, and schedule versioned curriculum", async ({ page, context, request, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const leader = randomUUID();
  const member = randomUUID();
  const semester = randomUUID();
  const cohort = randomUUID();
  const tokens = [randomUUID(), randomUUID()];
  const slug = `curriculum-${cohort.slice(0, 8)}`;
  const trackName = `Engineering ${slug}`;
  const title = `Roadmap ${slug}`;
  const newTitle = `Revised roadmap ${slug}`;
  const origin = new URL(baseURL!).origin;
  const enrolment = randomUUID();
  const cohortPath = `/admin/cohorts/${cohort}`;
  const publicPath = `/roadmaps/${slug}`;
  const signIn = (index: number) => context.addCookies([{ name: "authjs.session-token", url: origin, value: tokens[index] }]);
  const future = (days: number, hour: number) => {
    const date = new Date(Date.now() + (days * 24 + 3) * 3600_000).toISOString().slice(0, 10);
    return `${date}T${String(hour).padStart(2, "0")}:00`;
  };
  const confirm = async (trigger: string, action: string) => {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
  };

  async function addTemplate(index: number, title: string) {
    await page.getByRole("button", { name: "Add session template" }).click();
    await page.getByRole("textbox", { name: `Template ${index} title` }).fill(title);
    await page.getByRole("textbox", { name: `Template ${index} description` }).fill(`Practice activities for ${title}.`);
    await page.getByRole("textbox", { name: `Template ${index} objectives` }).fill("Complete a paired exercise.");
  }

  try {
    await db.query(`insert into users (id, normalized_email, display_name, email_verified_at)
      values ($1, $2, 'Curriculum leader', now()), ($3, $4, 'Curriculum member', now())`,
    [leader, `${leader}@example.com`, member, `${member}@example.com`]);
    await db.query("insert into club_memberships (user_id, changed_by_user_id, role) values ($1, $1, 'LEADER'), ($2, $1, 'MEMBER')", [leader, member]);
    await db.query(`insert into sessions (session_token, user_id, expires_at)
      values ($1, $2, now() + interval '1 hour'), ($3, $4, now() + interval '1 hour')`, [tokens[0], leader, tokens[1], member]);
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Curriculum semester', $2, current_date, current_date)", [semester, slug]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $2, $3, 'Curriculum cohort', 'A test cohort', 'ACTIVE', now(), now() - interval '2 days',
      now() - interval '1 day', now() - interval '1 day', now() + interval '8 weeks')`, [cohort, semester, slug]);
    await db.query("insert into cohort_enrolments (id, cohort_id, user_id, created_by_user_id) values ($1, $2, $3, $4)",
      [enrolment, cohort, member, leader]);

    await page.goto(`${cohortPath}/sessions/new`);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`${cohortPath}/sessions/new`);
    await signIn(1);
    expect((await page.goto("/admin/roadmaps"))?.status()).toBe(404);
    await signIn(0);
    await page.goto("/admin/roadmaps?view=tracks");
    await page.getByRole("button", { name: "Create track", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Track name" }).fill(trackName);
    await dialog.getByRole("textbox", { name: "Slug", exact: true }).fill(slug);
    await dialog.getByRole("textbox", { name: "Description" }).fill("Engineering practice.");
    await dialog.getByRole("spinbutton", { name: "Sort order" }).fill("20");
    await dialog.getByRole("button", { name: "Create track", exact: true }).click();
    await expect(page.getByRole("row").filter({ hasText: trackName })).toContainText("Active");
    await page.goto("/admin/roadmaps/new");
    await page.getByRole("combobox", { name: "Track", exact: true }).selectOption({ label: trackName });
    await page.getByRole("textbox", { name: "Roadmap title" }).fill(title);
    await page.getByRole("textbox", { name: "Public slug" }).fill(slug);
    await page.getByRole("textbox", { name: "Summary" }).fill("A roadmap with paired exercises.");
    await page.getByRole("button", { name: "Create roadmap draft" }).click();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    const firstPath = new URL(page.url()).pathname;
    const revisionOne = firstPath.split("/").at(-1)!;
    const roadmapPath = firstPath.split("/revisions/")[0];
    const otherContext = await page.context().browser()!.newContext();
    try {
      const visitor = await otherContext.newPage();
      expect((await visitor.goto(`${origin}${publicPath}`))?.status()).toBe(404);
    } finally {
      await otherContext.close();
    }

    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole("button", { name: "Add week", exact: true }).click();
    await page.getByRole("textbox", { name: "Week title" }).fill("Testing");
    await page.getByRole("textbox", { name: "Week objectives" }).fill("Test a small unit.");
    await addTemplate(1, "Write a check");
    await addTemplate(2, "Review together");
    await page.getByRole("combobox", { name: "Template 2 suggested weekday" }).selectOption("7");
    await page.getByRole("spinbutton", { name: "Template 2 suggested minutes" }).fill("60");
    await page.getByRole("button", { name: "Move template 2 up" }).press("Enter");
    await expect(page.getByRole("textbox", { name: "Template 1 title" })).toHaveValue("Review together");
    await page.getByRole("button", { name: "Add week", exact: true }).click();
    await page.getByRole("textbox", { name: "Week title" }).fill("Foundations");
    await page.getByRole("textbox", { name: "Week objectives" }).fill("Read the requirements.");
    await page.getByRole("button", { name: "Move week up" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Week 1", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add resource", exact: true }).click();
    await page.getByRole("textbox", { name: "Resource 1 title" }).fill("Practice notes");
    await page.getByRole("textbox", { name: "Resource 1 HTTPS URL" }).fill("https://example.com/notes");
    await page.getByRole("button", { name: "Preview draft" }).click();
    await expect(page.getByRole("region", { name: "Draft preview" })).toContainText("Foundations");
    await page.getByRole("button", { name: "Back to editor" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(axe.violations).toEqual([]);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    await confirm("Publish revision", "Confirm publish revision");
    await expect(page.getByText("Current public", { exact: true })).toBeVisible();
    await page.goto("/admin/roadmaps");
    await expect(page.getByRole("row").filter({ hasText: title })).toContainText("Revision 1 · 2 weeks");
    await page.goto(publicPath);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await page.getByText("Jump to a week", { exact: true }).press("Enter");
    await expect(page.getByRole("link", { name: "Week 1 Foundations" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Week 2 Testing" })).toBeVisible();

    await page.goto(`${cohortPath}/roadmaps`);
    await page.getByRole("combobox", { name: "Track", exact: true }).selectOption({ label: trackName });
    await page.getByRole("combobox", { name: "Published revision" }).selectOption(revisionOne);
    await confirm("Pin revision", "Confirm pin");
    await expect(page.getByText("Pinned revision 1")).toBeVisible();
    await page.getByRole("link", { name: "Schedule session" }).click();
    await page.getByRole("combobox", { name: "Week", exact: true }).selectOption({ label: "Week 2 · Testing" });
    await page.getByRole("combobox", { name: "Session template" }).selectOption({ label: "Review together" });
    await expect(page.getByRole("textbox", { name: "Session title" })).toHaveValue("Review together");
    await page.getByLabel("Starts (EAT)").fill(future(6, 10));
    await page.getByLabel("Ends (EAT)").fill(future(6, 11));
    await page.getByRole("textbox", { name: "Location or HTTPS meeting link (optional)" }).fill("Private cohort room");
    await page.getByRole("button", { name: "Create draft session" }).click();
    await expect(page.getByRole("heading", { name: "Review together", level: 1 })).toBeVisible();
    const scheduled = new URL(page.url()).pathname;
    const sessionId = scheduled.split("/").at(-1);
    await confirm("Publish session", "Confirm publish session");
    await expect(page.getByText("Published", { exact: true })).toBeVisible();
    await page.getByLabel("Starts (EAT)").fill(future(7, 10));
    await page.getByLabel("Ends (EAT)").fill(future(7, 11));
    const reschedule = page.waitForResponse((response) => response.request().method() === "PATCH" &&
      new URL(response.url()).pathname === `/api/v1/admin/sessions/${sessionId}`);
    await page.getByRole("button", { name: "Save session" }).click();
    expect((await reschedule).status()).toBe(200);
    await expect(page.getByLabel("Starts (EAT)")).toHaveValue(future(7, 10));
    const savedSchedule = await db.query("select extract(day from starts_at at time zone 'Africa/Nairobi')::int as day from club_sessions where id = $1", [sessionId]);
    expect(savedSchedule.rows[0].day).toBe(Number(future(7, 10).slice(8, 10)));

    await page.goto(`${cohortPath}/sessions/new`);
    await page.getByRole("combobox", { name: "Week", exact: true }).selectOption({ label: "Week 2 · Testing" });
    await page.getByRole("textbox", { name: "Session title" }).fill("Extra workshop");
    await page.getByRole("textbox", { name: "Description" }).fill("A session without a template.");
    await page.getByLabel("Starts (EAT)").fill(future(8, 13));
    await page.getByLabel("Ends (EAT)").fill(future(8, 14));
    await page.getByRole("button", { name: "Create draft session" }).click();
    await expect(page.getByRole("heading", { name: "Extra workshop", level: 1 })).toBeVisible();
    await confirm("Cancel session", "Confirm cancel session");
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Starts (EAT)")).toHaveAttribute("readonly", "");
    await page.goto(`/admin/sessions?cohort=${cohort}&status=CANCELLED`);
    await expect(page.getByRole("link", { name: "Extra workshop" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Review together" })).toHaveCount(0);

    await page.goto(firstPath);
    await confirm("Create draft", "Confirm create draft");
    await expect(page.getByRole("textbox", { name: "Roadmap title" })).toBeVisible();
    const revisionTwo = new URL(page.url()).pathname.split("/").at(-1)!;
    await db.query("update roadmap_revisions set version = version + 1 where id = $1", [revisionTwo]);
    await page.getByRole("textbox", { name: "Roadmap title" }).fill(newTitle);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "record changed" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Roadmap title" })).toHaveValue(newTitle);
    page.once("dialog", (prompt) => prompt.accept());
    await page.getByRole("button", { name: "Reload record" }).click();
    await expect(page.getByRole("textbox", { name: "Roadmap title" })).toHaveValue(title);
    await page.getByRole("textbox", { name: "Roadmap title" }).fill(newTitle);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    await confirm("Publish revision", "Confirm publish revision");
    await expect(page.getByText("Current public", { exact: true })).toBeVisible();
    const replacement = await request.post(`/api/v1/admin/cohorts/${cohort}/roadmaps`, {
      headers: { Origin: origin, Cookie: `authjs.session-token=${tokens[0]}` }, data: { revisionId: revisionTwo },
    });
    expect(replacement.status()).toBe(409);
    await page.goto(`${cohortPath}/roadmaps`);
    await expect(page.getByText("Pinned revision 1")).toBeVisible();
    await expect(page.getByText("2 scheduled sessions")).toBeVisible();
    await page.goto(publicPath);
    await expect(page.getByRole("heading", { name: newTitle, level: 1 })).toBeVisible();
    expect(await page.content()).not.toContain("Private cohort room");

    await page.goto(roadmapPath);
    const unpublished = page.waitForResponse((response) => response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/v1${roadmapPath}/unpublish`);
    await confirm("Unpublish roadmap", "Confirm unpublish roadmap");
    expect((await unpublished).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Unpublish roadmap", exact: true })).toHaveCount(0);
    expect((await page.goto(publicPath))?.status()).toBe(404);
    await signIn(1);
    await page.goto(`/app/cohorts/${cohort}/roadmap`);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByText("Pinned revision 1")).toBeVisible();
    await page.goto(`/app/sessions/${sessionId}`);
    await expect(page.getByText("Private cohort room")).toBeVisible();
    expect((await page.goto(scheduled))?.status()).toBe(404);
  } finally {
    try {
      const revisionIds = "select rr.id from roadmap_revisions rr join roadmaps r on r.id = rr.roadmap_id where r.slug = $1";
      await db.query("delete from audit_events where actor_user_id = $1", [leader]);
      await db.query("delete from club_sessions where cohort_roadmap_id in (select id from cohort_roadmaps where cohort_id = $1)", [cohort]);
      await db.query("delete from cohort_roadmaps where cohort_id = $1", [cohort]);
      await db.query(`delete from roadmap_session_templates where roadmap_week_id in (select id from roadmap_weeks where roadmap_revision_id in (${revisionIds}))`, [slug]);
      await db.query(`delete from roadmap_weeks where roadmap_revision_id in (${revisionIds})`, [slug]);
      await db.query("update roadmaps set current_public_revision_id = null where slug = $1", [slug]);
      await db.query("delete from roadmap_revisions where roadmap_id in (select id from roadmaps where slug = $1)", [slug]);
      await db.query("delete from roadmaps where slug = $1", [slug]);
      await db.query("delete from tracks where slug = $1", [slug]);
      await db.query("delete from cohort_enrolments where id = $1", [enrolment]);
      await db.query("delete from cohorts where id = $1", [cohort]);
      await db.query("delete from semesters where id = $1", [semester]);
      await db.query("delete from sessions where user_id = any($1::uuid[])", [[leader, member]]);
      await db.query("delete from club_memberships where user_id = any($1::uuid[])", [[leader, member]]);
      await db.query("delete from users where id = any($1::uuid[])", [[leader, member]]);
    } finally {
      await db.end();
    }
  }
});
