import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("leaders manage membership, invitations, cohort capacity, and admissions", async ({ page, context, request, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const leader = randomUUID();
  const member = randomUUID();
  const applicant = randomUUID();
  const second = randomUUID();
  const userIds = [leader, member, applicant, second];
  const tokens = userIds.map(() => randomUUID());
  const slug = `leader-${leader.slice(0, 8)}`;
  const cohortName = `Leadership cohort ${slug}`;
  const termName = `Leadership semester ${slug}`;
  const inviteEmail = `${slug}-invite@example.com`;
  const origin = new URL(baseURL!).origin;
  const privateNote = "Internal admissions note for leaders.";
  const memberPath = `/admin/members/${member}`;
  const logIn = (index: number) => context.addCookies([{ name: "authjs.session-token", url: origin, value: tokens[index] }]);
  const localDate = (days: number) => new Date(Date.now() + (days * 24 + 3) * 3600_000).toISOString().slice(0, 16);
  const confirm = async (trigger: string, action: string, reason?: string) => {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    const dialog = page.getByRole("dialog");
    if (reason) await dialog.getByRole("textbox", { name: "Reason", exact: true }).fill(reason);
    await dialog.getByRole("button", { name: action, exact: true }).click();
    return dialog;
  };
  let cohortId: string | undefined;

  try {
    const names = ["Fixture leader", "Membership candidate", "Applicant One", "Applicant Two"];
    for (const [index, id] of userIds.entries()) {
      await db.query("insert into users (id, normalized_email, display_name, email_verified_at) values ($1, $2, $3, now())",
        [id, `${id}@example.com`, names[index]]);
      await db.query("insert into sessions (session_token, user_id, expires_at) values ($1, $2, now() + interval '1 hour')",
        [tokens[index], id]);
    }
    await db.query("insert into club_memberships (user_id, changed_by_user_id, role) values ($1, $1, 'LEADER'), ($2, $1, 'MEMBER')",
      [leader, member]);
    await page.goto("/admin/cohorts/new");
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/admin/cohorts/new");
    await logIn(1);
    expect((await page.goto("/admin/members"))?.status()).toBe(404);
    expect(await page.content()).not.toContain(`${leader}@example.com`);

    await logIn(0);
    await page.goto(memberPath);
    await expect(page.getByRole("button", { name: "Promote to leader" })).toHaveCount(0);
    await page.getByRole("link", { name: "Verify your email" }).click();
    await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(memberPath);
    await db.query("update sessions set authenticated_at = now() where session_token = $1", [tokens[0]]);
    await page.getByRole("link", { name: "Back to leadership workspace" }).click();
    await confirm("Promote to leader", "Confirm promote to leader");
    await expect(page.getByRole("button", { name: "Change to member", exact: true })).toBeVisible();
    await confirm("Change to member", "Confirm change to member");
    await expect(page.getByRole("button", { name: "Promote to leader", exact: true })).toBeVisible();
    await confirm("Suspend member", "Confirm suspend member");
    await expect(page.getByText("Suspended", { exact: true })).toBeVisible();
    expect((await db.query("select session_token from sessions where user_id = $1", [member])).rows).toHaveLength(0);
    await confirm("Restore membership", "Confirm restore membership");
    await expect(page.getByRole("button", { name: "Suspend member", exact: true })).toBeVisible();

    await page.goto("/admin/members/invites");
    await page.getByRole("button", { name: "Invite member", exact: true }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: "Personal email" }).fill(inviteEmail);
    await page.getByRole("button", { name: "Create invitation", exact: true }).click();
    const inviteRow = page.getByRole("row").filter({ hasText: inviteEmail });
    await expect(inviteRow).toContainText("Pending");
    await inviteRow.getByRole("button", { name: "Revoke invitation" }).click();
    await page.getByRole("button", { name: "Confirm revoke invitation", exact: true }).click();
    await expect(inviteRow).toContainText("Revoked");

    await page.goto("/admin/semesters");
    await page.getByRole("button", { name: "Create semester", exact: true }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Semester name" }).fill(termName);
    await dialog.getByRole("textbox", { name: "Slug", exact: true }).fill(slug);
    await dialog.getByLabel("Start date").fill(localDate(-2).slice(0, 10));
    await dialog.getByLabel("End date").fill(localDate(25).slice(0, 10));
    await dialog.getByRole("button", { name: "Create semester", exact: true }).click();
    await expect(page.getByRole("row").filter({ hasText: termName })).toContainText("Planned");

    await page.goto("/admin/cohorts/new");
    await page.getByRole("combobox", { name: "Semester", exact: true }).selectOption({ label: termName });
    await page.getByRole("textbox", { name: "Cohort name" }).fill(cohortName);
    await page.getByRole("textbox", { name: "Public slug" }).fill(slug);
    await page.getByRole("textbox", { name: "Public description" }).fill("Local admissions cohort.");
    await page.getByLabel("Cohort starts (EAT)").fill(localDate(4));
    await page.getByLabel("Cohort ends (EAT)").fill(localDate(20));
    await page.getByLabel("Registration opens (EAT)").fill(localDate(-1));
    await page.getByLabel("Registration closes (EAT)").fill(localDate(5));
    await page.getByRole("spinbutton", { name: "Capacity (optional)" }).fill("1");
    await page.getByRole("checkbox", { name: "Allow applications during the registration window" }).check();
    await page.getByRole("button", { name: "Save draft cohort" }).click();
    await expect(page.getByRole("heading", { name: cohortName, level: 1 })).toBeVisible();
    cohortId = new URL(page.url()).pathname.split("/").at(-1)!;
    await expect(page.getByRole("link", { name: "View public registration" })).toHaveCount(0);
    await confirm("Publish cohort", "Confirm publish cohort");
    await expect(page.getByRole("link", { name: "View public registration" })).toHaveAttribute("href", `/register/${slug}`);
    await expect(page.getByText("Applications open", { exact: true })).toBeVisible();
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.getByRole("button", { name: "Copy registration link" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Registration link copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/register/${slug}`);

    await page.goto(`/admin?cohort=${cohortId}`);
    await expect(page.getByRole("navigation", { name: "Leadership workspace" }).getByRole("link", { name: "Sessions", exact: true }))
      .toHaveAttribute("href", `/admin/sessions?cohort=${cohortId}`);
    const reviewTools = page.getByRole("navigation", { name: "Cohort review tools" });
    await expect(reviewTools.getByRole("link", { name: "Assignments and submissions" }))
      .toHaveAttribute("href", `/admin/assignments?cohort=${cohortId}`);
    await expect(reviewTools.getByRole("link", { name: "Session reports" }))
      .toHaveAttribute("href", `/admin/reports?cohortId=${cohortId}`);

    const enrolmentsPath = `/admin/cohorts/${cohortId}/enrolments`;
    await page.goto(`${enrolmentsPath}?candidate=${member}%40example.com`);
    await page.getByRole("combobox", { name: "Verified member" }).selectOption(member);
    await page.getByRole("button", { name: "Enrol member", exact: true }).click();
    const enrolment = page.getByRole("row").filter({ hasText: "Membership candidate" });
    await expect(enrolment).toContainText("Direct enrolment");
    await enrolment.getByRole("button", { name: "Withdraw enrolment", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Reason" }).fill("Release the fixture place.");
    await dialog.getByRole("button", { name: "Confirm withdraw enrolment" }).click();
    await expect(enrolment).toContainText("Withdrawn");

    const applicationIds = [];
    for (const index of [2, 3]) {
      const submission = await request.post(`/api/v1/cohorts/${cohortId}/applications`, {
        headers: { Origin: origin, Cookie: `authjs.session-token=${tokens[index]}`, "Idempotency-Key": randomUUID() },
        data: {
          fullName: names[index], programmeOfStudy: "Software Engineering", motivation: "I would like to build software with the cohort.",
          personalEmailConfirmed: true, privacyNoticeVersion: "browser-fixture",
        },
      });
      expect(submission.status()).toBe(201);
      applicationIds.push((await submission.json()).data.id);
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/admin/applications?cohort=${cohortId}`);
    await page.getByRole("link", { name: "Review Applicant One" }).click();
    await expect(page.getByRole("heading", { name: "Applicant One", level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(axe.violations).toEqual([]);
    await page.getByRole("textbox", { name: "Internal reviewer note" }).fill(privateNote);
    await page.getByRole("textbox", { name: "Message to applicant (optional)" }).fill("Welcome to App Factory.");
    await confirm("Approve", "Confirm approval");
    await expect(page.getByRole("heading", { name: "Recorded decision" })).toBeVisible();

    await page.goto(`/admin/applications/${applicationIds[1]}`);
    await page.getByRole("textbox", { name: "Internal reviewer note" }).fill("Please review the available places.");
    dialog = await confirm("Approve", "Confirm approval");
    await expect(dialog.getByRole("alert")).toContainText("reached its capacity");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Internal reviewer note" })).toHaveValue("Please review the available places.");
    await db.query("update applications set version = version + 1 where id = $1", [applicationIds[1]]);
    dialog = await confirm("Reject", "Confirm rejection");
    await expect(dialog.getByRole("alert")).toContainText("record changed");
    await dialog.getByRole("button", { name: "Reload record" }).click();
    await expect(page.getByRole("heading", { name: "Review decision" })).toBeVisible();
    await confirm("Reject", "Confirm rejection");
    await expect(page.getByText("Rejected", { exact: true }).first()).toBeVisible();
    await confirm("Reopen application", "Confirm reopen application", "Review another intake option.");
    await expect(page.getByText("Reopened: Review another intake option.")).toBeVisible();

    await page.goto(`/admin/cohorts/${cohortId}/progress`);
    await expect(page.getByRole("row").filter({ hasText: "Applicant One" })).toContainText("0 of 0");
    await page.goto(memberPath);
    await confirm("Remove member", "Confirm remove member");
    await expect(page.getByText("Removed", { exact: true }).first()).toBeVisible();
    await confirm("Restore membership", "Confirm restore membership");
    await expect(page.getByRole("row").filter({ hasText: cohortName })).toContainText("Withdrawn");

    await logIn(2);
    await page.goto(`/account/applications/${applicationIds[0]}`);
    await expect(page.getByText("Welcome to App Factory.")).toBeVisible();
    expect(await page.content()).not.toContain(privateNote);
    expect((await page.goto(`/admin/applications/${applicationIds[0]}`))?.status()).toBe(404);

    await logIn(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/members");
    const navigation = page.getByRole("navigation", { name: "Leadership workspace" });
    await navigation.getByRole("link", { name: "Cohorts", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cohorts", exact: true })).toBeVisible();
    await db.query("update club_memberships set role = 'MEMBER' where user_id = $1", [leader]);
    await page.goBack();
    await expect(navigation).toBeHidden();
    expect((await page.reload())?.status()).toBe(404);

    await db.query("update club_memberships set role = 'LEADER' where user_id = $1", [leader]);
    await page.goto(memberPath);
    await page.getByRole("button", { name: "Suspend member", exact: true }).click();
    await db.query("update club_memberships set role = 'MEMBER' where user_id = $1", [leader]);
    await page.getByRole("dialog").getByRole("button", { name: "Confirm suspend member" }).click();
    await expect(navigation).toBeHidden();
    await expect(page.getByRole("dialog")).toBeHidden();
  } finally {
    try {
      const deliveryKeys = "select dedupe_key from email_deliveries where recipient_user_id = any($1::uuid[]) or recipient_email = $2";
      await db.query(`delete from outbox_jobs where dedupe_key in (${deliveryKeys})`, [userIds, inviteEmail]);
      await db.query("delete from email_deliveries where recipient_user_id = any($1::uuid[]) or recipient_email = $2", [userIds, inviteEmail]);
      await db.query("delete from audit_events where actor_user_id = any($1::uuid[])", [userIds]);
      await db.query("delete from idempotency_records where actor_key = any($1::text[])", [userIds]);
      await db.query("delete from cohort_enrolments where cohort_id = (select id from cohorts where slug = $1)", [slug]);
      await db.query("delete from applications where cohort_id = (select id from cohorts where slug = $1)", [slug]);
      await db.query("delete from cohorts where slug = $1", [slug]);
      await db.query("delete from semesters where slug = $1", [slug]);
      await db.query("delete from member_invites where email_normalized = $1", [inviteEmail]);
      await db.query("delete from sessions where user_id = any($1::uuid[])", [userIds]);
      await db.query("delete from club_memberships where user_id = any($1::uuid[])", [userIds]);
      await db.query("delete from users where id = any($1::uuid[])", [userIds]);
    } finally {
      await db.end();
    }
  }
});
