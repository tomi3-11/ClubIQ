import { createHash, randomBytes, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("verifies registration, status updates, membership access, and account actions", async ({ page, context, request, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const student = randomUUID();
  const second = randomUUID();
  const leader = randomUUID();
  const users = [student, second, leader];
  const email = `${student}@example.com`;
  const semester = randomUUID();
  const open = randomUUID();
  const closed = randomUUID();
  const slug = `admissions-${open.slice(0, 8)}`;
  const title = "Admissions test cohort";
  const studentSession = randomUUID();
  const secondSession = randomUUID();
  const leaderSession = randomUUID();
  const origin = new URL(baseURL!).origin;
  const registration = `/register/${slug}`;
  const invite = randomUUID();
  const inviteToken = randomBytes(32).toString("base64url");
  const secretNote = "Internal fixture note for leaders only.";
  const signInAs = (value: string) => context.addCookies([{ name: "authjs.session-token", url: origin, value }]);
  const leaderHeaders = { Origin: origin, Cookie: `authjs.session-token=${leaderSession}` };

  async function submitApplication() {
    await page.getByLabel("Programme of study").fill("Software Engineering");
    await page.getByLabel("Motivation").fill("I want to build and ship a project with the cohort.");
    await page.getByLabel("I confirm that my verified email").check();
    await page.getByLabel("I acknowledge the privacy notice").check();
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(page.getByText("Application received. A leader will review it.")).toBeVisible();
    return new URL(page.url()).pathname.split("/").at(-1);
  }

  try {
    await db.query(`insert into users (id, display_name, normalized_email, email_verified_at)
      values ($1, 'Student Applicant', $2, now()), ($3, 'Second Applicant', $4, now()), ($5, 'Leader', $6, now())`,
    [student, email, second, `${second}@example.com`, leader, `${leader}@example.com`]);
    await db.query(`insert into sessions (session_token, user_id, expires_at)
      values ($1, $2, now() + interval '1 hour'), ($3, $4, now() + interval '1 hour'), ($5, $6, now() + interval '1 hour')`,
    [studentSession, student, secondSession, second, leaderSession, leader]);
    await db.query("insert into club_memberships (user_id, role, changed_by_user_id) values ($1, 'LEADER', $1)", [leader]);
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Fixture', $2, current_date, current_date)", [semester, slug]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_enabled, registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $2, $3, $4, 'An admissions test fixture.', 'UPCOMING', now(), true,
              now() - interval '1 day', now() + interval '3 days', now(), now() + interval '30 days'),
             ($5, $2, $6, 'Closed fixture', 'A closed test fixture.', 'UPCOMING', now(), false,
              now() - interval '1 day', now() + interval '3 days', now(), now() + interval '30 days')`,
    [open, semester, slug, title, closed, `${slug}-closed`]);
    await db.query(`insert into member_invites (id, email_normalized, expires_at, token_hash, invited_by_user_id)
      values ($1, $2, now() - interval '1 day', $3, $4)`,
    [invite, `${second}@example.com`, createHash("sha256").update(inviteToken).digest("hex"), leader]);

    await page.goto(`${registration}-closed`);
    await expect(page.getByText("This cohort is currently closed to applications.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);
    await page.goto(registration);
    await page.getByRole("link", { name: "Sign in to apply" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to ClubIQ", exact: true })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(registration);

    await signInAs(studentSession);
    await page.goto("/");
    const portal = page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name: "Open ClubIQ" });
    await expect(portal).toHaveAttribute("href", "/app");
    await portal.click();
    await expect(page).toHaveURL(`${origin}/app`);
    await expect(page.getByRole("heading", { name: "Register for Friday Studio" })).toBeVisible();
    const workspace = page.getByRole("navigation", { name: "Member workspace" });
    await expect(workspace.getByRole("link")).toHaveText(["Overview", "Account settings", "My applications"]);
    await expect(page.getByRole("main").locator(`a[href="${registration}"]`)).toHaveCount(0);
    for (const path of ["/app/members", "/app/reports", `/app/cohorts/${open}/assignments`]) {
      await page.goto(path);
      await expect(page).toHaveURL(`${origin}/app`);
    }
    expect((await context.request.get("/api/v1/members")).status()).toBe(403);
    await workspace.getByRole("link", { name: "Account settings" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Account settings");
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Public navigation" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save display name" })).toBeDisabled();
    await page.getByLabel("Display name").fill("X");
    await expect(page.getByText("Use at least 2 characters.")).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByLabel("Display name")).toHaveValue("Student Applicant");
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("dialog").getByRole("link", { name: "My applications" }).click();
    await expect(page.getByRole("heading", { name: "No applications yet" })).toBeVisible();
    await page.goto(registration);
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(page.getByLabel("I acknowledge the privacy notice")).not.toBeChecked();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const applicationId = await submitApplication();
    const detailURL = page.url();

    await page.goto(registration);
    await expect(page.getByRole("link", { name: "View application" })).toHaveAttribute("href", new URL(detailURL).pathname);
    await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);
    await page.getByRole("link", { name: "View application" }).click();
    await page.getByText("Edit application", { exact: true }).click();
    await page.getByLabel("Year of study").fill("3");
    await page.getByLabel("I confirm that my verified email").check();
    await page.getByLabel("I acknowledge the privacy notice").check();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("3", { exact: true })).toBeVisible();

    await signInAs(secondSession);
    expect((await page.goto(detailURL))?.status()).toBe(404);
    await page.goto(`/invite/accept#token=${inviteToken}`);
    await expect(page).toHaveURL(/\/invite\/accept$/);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "expired" })).toBeVisible();

    await page.goto(registration);
    const secondApplication = await submitApplication();
    await page.getByRole("button", { name: "Withdraw application" }).click();
    await page.getByRole("button", { name: "Keep application" }).click();
    await expect(page.getByText("Pending review", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Withdraw application" }).click();
    await page.getByRole("button", { name: "Confirm withdrawal" }).click();
    await expect(page.getByText("Withdrawn", { exact: true })).toBeVisible();
    const reopen = await request.post(`/api/v1/admin/applications/${secondApplication}/reopen`, {
      headers: leaderHeaders, data: { version: 2, reason: "Fixture review requested" },
    });
    expect(reopen.status()).toBe(200);
    const rejection = await request.post(`/api/v1/admin/applications/${secondApplication}/decision`, {
      headers: leaderHeaders,
      data: { version: 3, decision: "REJECT", reviewerNote: secretNote, publicDecisionMessage: "Please check upcoming cohorts." },
    });
    expect(rejection.status()).toBe(200);
    await page.reload();
    await expect(page.getByText("Rejected", { exact: true })).toBeVisible();
    await expect(page.getByText("Please check upcoming cohorts.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open cohort" })).toHaveCount(0);
    expect(await page.content()).not.toContain(secretNote);

    const decision = await request.post(`/api/v1/admin/applications/${applicationId}/decision`, {
      headers: leaderHeaders,
      data: { version: 2, decision: "APPROVE", reviewerNote: secretNote, publicDecisionMessage: "Welcome to the cohort." },
    });
    expect(decision.ok()).toBe(true);
    await signInAs(studentSession);
    await page.goto(detailURL);
    await expect(page.getByText("Approved", { exact: true })).toBeVisible();
    await expect(page.getByText("Welcome to the cohort.")).toBeVisible();
    expect(await page.content()).not.toContain(secretNote);
    await page.getByRole("link", { name: "Open cohort" }).click();
    await expect(page).toHaveURL(/\/app\?cohort=/);
    await expect(page.getByText("Active enrolment")).toBeVisible();
    const accountMenu = page.getByRole("button", { name: "Account", exact: true });
    await accountMenu.press("Enter");
    await page.getByRole("menu", { name: "Account" }).getByRole("menuitem", { name: "Account settings" }).click();
    await expect(page).toHaveURL(/\/account\/profile$/);
    await expect(page.getByText("Active member", { exact: true })).toBeVisible();
    await page.getByLabel("Display name").fill("Updated Applicant");
    await page.getByRole("button", { name: "Save display name" }).click();
    await expect(page.getByRole("main").getByRole("status")).toHaveText("Display name saved.");
    await expect(accountMenu).toContainText("Updated Applicant");
    await page.reload();
    await expect(page.getByLabel("Display name")).toHaveValue("Updated Applicant");
    await page.goto("/app");
    await page.getByRole("button", { name: "Account", exact: true }).press("Enter");
    await page.getByRole("menu", { name: "Account" }).getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(`${origin}/`);
    await page.goto(detailURL);
    await expect(page.getByRole("heading", { name: "Sign in to ClubIQ", exact: true })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(new URL(detailURL).pathname);
  } finally {
    try {
      const emailKeys = "select dedupe_key from email_deliveries where recipient_user_id = any($1::uuid[])";
      await db.query(`delete from outbox_jobs where dedupe_key in (${emailKeys})`, [users]);
      await db.query("delete from email_deliveries where recipient_user_id = any($1::uuid[])", [users]);
      await db.query("delete from audit_events where actor_user_id = any($1::uuid[])", [users]);
      await db.query("delete from idempotency_records where actor_key = any($1::text[])", [users]);
      await db.query("delete from cohort_enrolments where cohort_id = any($1::uuid[])", [[open, closed]]);
      await db.query("delete from applications where cohort_id = any($1::uuid[])", [[open, closed]]);
      await db.query("delete from cohorts where id = any($1::uuid[])", [[open, closed]]);
      await db.query("delete from semesters where id = $1", [semester]);
      await db.query("delete from member_invites where id = $1", [invite]);
      await db.query("delete from club_memberships where user_id = any($1::uuid[])", [users]);
      await db.query("delete from sessions where user_id = any($1::uuid[])", [users]);
      await db.query("delete from users where id = any($1::uuid[])", [users]);
    } finally {
      await db.end();
    }
  }
});
