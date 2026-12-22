import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("leaders record attendance and publish, revise, and export reports", async ({ page, context, request, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const leader = randomUUID();
  const student = randomUUID();
  const peer = randomUUID();
  const users = [leader, student, peer];
  const tokens = users.map(() => randomUUID());
  const semester = randomUUID();
  const cohort = randomUUID();
  const track = randomUUID();
  const roadmap = randomUUID();
  const revision = randomUUID();
  const week = randomUUID();
  const pin = randomUUID();
  const session = randomUUID();
  const image = randomUUID();
  const additionalReports = Array.from({ length: 20 }, () => randomUUID());
  const slug = `reporting-${session.slice(0, 8)}`;
  const title = `Session reflection ${slug}`;
  const origin = new URL(baseURL!).origin;
  const logIn = (index: number) => context.addCookies([{ name: "authjs.session-token", url: origin, value: tokens[index] }]);
  const sessionPath = `/admin/sessions/${session}`;
  let report: string | undefined;

  async function confirm(trigger: string, action: string) {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
  }

  async function download(trigger: string, format: "PDF" | "Markdown", totals: boolean) {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "Format" }).selectOption({ label: format });
    if (totals) await dialog.getByRole("checkbox", { name: "Include attendance totals" }).check();
    const started = page.waitForEvent("download");
    await dialog.getByRole("button", { name: `Download ${format}` }).click();
    const file = await started;
    const stream = await file.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    return { bytes: Buffer.concat(chunks), name: file.suggestedFilename() };
  }

  try {
    for (const [index, id] of users.entries()) {
      await db.query("insert into users (id, normalized_email, display_name, email_verified_at) values ($1, $2, $3, now())",
        [id, `${id}@example.com`, ["Report leader", "Attendance student", "Roster peer"][index]]);
      await db.query("insert into sessions (session_token, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [tokens[index], id]);
      await db.query("insert into club_memberships (user_id, changed_by_user_id, role) values ($1, $2, $3)",
        [id, leader, index === 0 ? "LEADER" : "MEMBER"]);
    }
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Reporting semester', $2, current_date, current_date)", [semester, slug]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $2, $3, 'Reporting cohort', 'A reporting fixture', 'ACTIVE', now(),
      now() - interval '3 days', now() - interval '2 days', now() - interval '1 day', now() + interval '7 days')`, [cohort, semester, slug]);
    await db.query(`insert into cohort_enrolments (id, cohort_id, user_id, created_by_user_id)
      values ($1, $2, $3, $4), ($5, $2, $6, $4)`, [randomUUID(), cohort, student, leader, randomUUID(), peer]);
    await db.query("insert into tracks (id, slug, name, description, sort_order) values ($1, $2, 'Reporting track', 'Fixture', 10)", [track, slug]);
    await db.query("insert into roadmaps (id, track_id, slug, title, summary) values ($1, $2, $3, 'Reporting roadmap', 'Fixture')", [roadmap, track, slug]);
    await db.query(`insert into roadmap_revisions (id, roadmap_id, revision_number, status, title_snapshot, summary_snapshot, published_at, published_by_user_id)
      values ($1, $2, 1, 'PUBLISHED', 'Reporting roadmap', 'Fixture', now(), $3)`, [revision, roadmap, leader]);
    await db.query(`insert into roadmap_weeks (id, roadmap_revision_id, week_number, title, objectives, resources)
      values ($1, $2, 1, 'Review', '["Review the work"]', '[]')`, [week, revision]);
    await db.query(`insert into cohort_roadmaps (id, cohort_id, track_id, roadmap_id, roadmap_revision_id, assigned_by_user_id)
      values ($1, $2, $3, $4, $5, $6)`, [pin, cohort, track, roadmap, revision, leader]);
    await db.query(`insert into club_sessions (id, cohort_roadmap_id, roadmap_revision_id, week_id, title, description,
      status, visibility, starts_at, ends_at)
      values ($1, $2, $3, $4, 'Review session', 'A completed fixture session', 'COMPLETED', 'PUBLISHED', now() - interval '3 hours', now() - interval '2 hours')`,
    [session, pin, revision, week]);

    await logIn(1);
    expect((await page.goto(`${sessionPath}/attendance`))?.status()).toBe(404);
    expect(await page.content()).not.toContain("Roster peer");
    await logIn(0);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/admin/attendance?cohort=${cohort}`);
    await page.getByRole("link", { name: "Review session", exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Attendance status for Attendance student" })).toHaveValue("");
    await page.getByRole("checkbox", { name: "Select Attendance student" }).check();
    await page.getByRole("button", { name: "Mark selected present" }).press("Enter");
    const studentRow = page.getByRole("listitem").filter({ hasText: "Attendance student" });
    await studentRow.getByText("Add note (optional)").click();
    await studentRow.getByRole("textbox", { name: "Attendance note for Attendance student" }).fill("Participated in the review.");
    await expect(page.getByText("1 unsaved attendance change")).toBeVisible();
    await page.getByRole("button", { name: "Save attendance", exact: true }).click();
    await expect(page.getByText("Attendance saved for 1 student.")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Attendance status for Roster peer" })).toHaveValue("");
    const rosterAxe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(rosterAxe.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await db.query("update attendance set version = version + 1 where session_id = $1 and user_id = $2", [session, student]);
    await page.getByRole("combobox", { name: "Attendance status for Attendance student" }).selectOption("LATE");
    await page.getByRole("combobox", { name: "Attendance status for Roster peer" }).selectOption("ABSENT");
    await page.getByRole("button", { name: "Save attendance", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "record changed" })).toBeVisible();
    expect((await db.query("select status from attendance where session_id = $1", [session])).rows).toEqual([{ status: "PRESENT" }]);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Reload record" }).click();
    await expect(page.getByRole("combobox", { name: "Attendance status for Roster peer" })).toHaveValue("");

    await page.goto(sessionPath);
    await page.getByRole("link", { name: "Create session report" }).click();
    await expect(page.getByText("Session report · Review session")).toBeVisible();
    await page.getByRole("combobox", { name: "Publication audience" }).selectOption("COHORT");
    await page.getByRole("textbox", { name: "Report title" }).fill(title);
    await page.getByRole("textbox", { name: "Summary" }).fill("Reflection and outcomes from the session.");
    await page.getByRole("button", { name: "Create report draft" }).click();
    await expect(page.getByRole("heading", { name: "Edit report draft", exact: true })).toBeVisible();
    const firstPath = new URL(page.url()).pathname;
    const reportPath = firstPath.split("/revisions/")[0];
    report = reportPath.split("/").at(-1)!;
    const firstRevision = firstPath.split("/").at(-1)!;

    const body = page.getByRole("textbox", { name: "Report body" });
    await body.click();
    await body.pressSequentially("Review outcomes");
    await page.getByRole("button", { name: "Heading 2", exact: true }).click();
    await expect(body.locator("h2")).toHaveText("Review outcomes");
    await body.press("Enter");
    await body.pressSequentially("The team paired on the exercises.");
    await page.getByRole("button", { name: "Link", exact: true }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "HTTPS URL" }).fill("http://example.com/notes");
    await page.getByRole("button", { name: "Set link", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("HTTPS");
    await page.getByRole("dialog").getByRole("textbox", { name: "HTTPS URL" }).fill("https://example.com/notes");
    await page.getByRole("button", { name: "Set link", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    await page.getByRole("button", { name: "Preview draft" }).click();
    await expect(page.getByRole("article", { name: "Report draft preview" }).getByRole("heading", { name: "Review outcomes" })).toBeVisible();
    await page.reload();
    await expect(body).toContainText("The team paired on the exercises.");

    await db.query(`insert into files (id, uploader_user_id, purpose, intended_resource_type, intended_resource_id,
      storage_key, safe_original_name, mime_type, size_bytes, state)
      values ($1, $2, 'REPORT_IMAGE', 'report', $3, $4, 'review.png', 'image/png', 128, 'QUARANTINED')`,
    [image, leader, report, `clubiq/files/${image}.png`]);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Scanning" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Insert image", exact: true })).toHaveCount(0);
    await db.query("update files set state = 'READY', content_hash = repeat('b',64) where id = $1", [image]);
    await page.getByRole("button", { name: "Check attachment status", exact: true }).click();
    await page.getByRole("button", { name: "Insert image", exact: true }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Alternative text" }).fill("Review diagram");
    await page.getByRole("dialog").getByRole("textbox", { name: "Caption (optional)" }).fill("Session evidence");
    await page.getByRole("button", { name: "Add image to report" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();

    await logIn(1);
    expect((await page.goto(`/app/reports/${report}`))?.status()).toBe(404);
    expect((await page.goto(firstPath))?.status()).toBe(404);
    await logIn(0);
    await page.goto(firstPath);
    await confirm("Publish report", "Confirm publish report");
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await logIn(1);
    await page.goto(`/app/reports/${report}`);
    await expect(page.getByRole("heading", { name: "Review outcomes" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Review diagram" })).toHaveAttribute("src", `/api/v1/files/${image}/download`);
    expect(await page.content()).not.toContain("Roster peer");
    const excluded = await request.get(`/api/v1/admin/reports/${report}/export?format=pdf`, {
      headers: { Cookie: `authjs.session-token=${tokens[1]}` },
    });
    expect(excluded.status()).toBe(403);
    await page.goto(`/app/cohorts/${cohort}/progress?view=attendance`);
    await expect(page.getByText("Participated in the review.")).toBeVisible();

    await logIn(0);
    await page.goto(reportPath);
    const single = await download("Export report", "Markdown", true);
    expect(single.name).toBe("clubiq-report.md");
    expect(single.bytes.toString("utf8")).toContain("1 present");
    expect(single.bytes.toString("utf8")).not.toContain("Roster peer");
    await page.goto(`/admin/reports?cohortId=${cohort}`);
    const collection = await download("Export collection", "PDF", true);
    expect(collection.name).toBe("clubiq-reports.pdf");
    expect(collection.bytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    await db.query(`insert into reports (id, cohort_id, semester_id, author_user_id, kind)
      select fixture.id, $2, $3, $4, 'GENERAL' from unnest($1::uuid[]) as fixture(id)`, [additionalReports, cohort, semester, leader]);
    await db.query(`insert into report_revisions (id, report_id, revision_number, state, title, summary, content_json, authored_by_user_id, published_at)
      select gen_random_uuid(), fixture.id, 1, 'PUBLISHED', 'Export cap fixture', 'Synthetic report', '{"type":"doc","content":[]}', $2, now()
      from unnest($1::uuid[]) as fixture(id)`, [additionalReports, leader]);
    await db.query(`update reports set current_published_revision_id = revisions.id from report_revisions revisions
      where reports.id = revisions.report_id and reports.id = any($1::uuid[])`, [additionalReports]);
    await page.getByRole("button", { name: "Export collection", exact: true }).click();
    const oversized = page.getByRole("dialog");
    await oversized.getByRole("button", { name: "Download PDF", exact: true }).click();
    await expect(oversized.getByRole("alert")).toContainText("Select fewer reports or a smaller date range");
    await oversized.getByRole("button", { name: "Cancel", exact: true }).click();

    await page.goto(reportPath);
    await confirm("Create draft revision", "Confirm create draft");
    await expect(page.getByRole("heading", { name: "Edit report draft" })).toBeVisible();
    const secondPath = new URL(page.url()).pathname;
    const secondRevision = secondPath.split("/").at(-1)!;
    await page.getByRole("button", { name: "Remove draft reference" }).click();
    await page.getByRole("textbox", { name: "Report title" }).fill(`${title} revised`);
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    const linked = await db.query("select revision_id from report_revision_files where file_id = $1", [image]);
    expect(linked.rows).toEqual([{ revision_id: firstRevision }]);
    expect(linked.rows.some((row) => row.revision_id === secondRevision)).toBe(false);
    await confirm("Publish report", "Confirm publish report");
    await expect(page.getByRole("heading", { name: `${title} revised`, level: 1 })).toBeVisible();
    await page.goto(reportPath);
    await page.getByRole("combobox", { name: "Publication audience" }).selectOption("CLUB");
    const changedAudience = page.waitForResponse((response) => response.request().method() === "PATCH" &&
      new URL(response.url()).pathname === `/api/v1/admin/reports/${report}`);
    await confirm("Change audience", "Confirm audience");
    expect((await changedAudience).status()).toBe(200);
    await expect(page.getByRole("combobox", { name: "Publication audience" })).toHaveValue("CLUB");
    const unpublished = page.waitForResponse((response) => response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/api/v1/admin/reports/${report}/unpublish`);
    await confirm("Unpublish report", "Confirm unpublish report");
    expect((await unpublished).status()).toBe(200);
    await logIn(1);
    expect((await page.goto(`/app/reports/${report}`))?.status()).toBe(404);
    await logIn(0);
    await page.goto(reportPath);
    await confirm("Archive report", "Confirm archive report");
    await expect(page.getByText("Archived", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Revision 2", exact: true })).toBeVisible();
  } finally {
    try {
      const reportId = report ?? (await db.query("select id from reports where session_id = $1 and author_user_id = $2", [session, leader])).rows[0]?.id ?? null;
      await db.query("update reports set current_published_revision_id = null where id = any($1::uuid[])", [additionalReports]);
      await db.query("delete from report_revisions where report_id = any($1::uuid[])", [additionalReports]);
      await db.query("delete from reports where id = any($1::uuid[])", [additionalReports]);
      await db.query("delete from audit_events where actor_user_id = $1", [leader]);
      await db.query("delete from attendance where session_id = $1", [session]);
      await db.query("delete from report_revision_files where revision_id in (select id from report_revisions where report_id = $1)", [reportId]);
      await db.query("update reports set current_published_revision_id = null where id = $1", [reportId]);
      await db.query("delete from report_revisions where report_id = $1", [reportId]);
      await db.query("delete from reports where id = $1", [reportId]);
      await db.query("delete from files where id = $1", [image]);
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
