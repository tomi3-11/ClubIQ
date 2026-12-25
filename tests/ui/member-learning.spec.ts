import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("shows pinned learning content and enforces member and cohort access", async ({ page, context, baseURL }) => {
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const student = randomUUID();
  const other = randomUUID();
  const users = [student, other];
  const studentSession = randomUUID();
  const otherSession = randomUUID();
  const semester = randomUUID();
  const cohort = randomUUID();
  const track = randomUUID();
  const roadmap = randomUUID();
  const pinned = randomUUID();
  const publicRevision = randomUUID();
  const week = randomUUID();
  const pin = randomUUID();
  const upcoming = randomUUID();
  const completed = randomUUID();
  const hidden = randomUUID();
  const assignment = randomUUID();
  const assignmentRevision = randomUUID();
  const codeAssignment = randomUUID();
  const codeRevision = randomUUID();
  const practice = randomUUID();
  const practiceCase = randomUUID();
  const pdf = randomUUID();
  const report = randomUUID();
  const reportRevision = randomUUID();
  const slug = `workspace-${cohort.slice(0, 8)}`;
  const root = `/app/cohorts/${cohort}`;
  const origin = new URL(baseURL!).origin;
  const signedInAs = (value: string) => context.addCookies([{ name: "authjs.session-token", url: origin, value }]);
  const reportContent = {
    type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Practice notes" }] },
      { type: "paragraph", content: [{ type: "text", text: "Cohort-only notes", marks: [{ type: "bold" }] }] },
    ],
  };

  try {
    await db.query(`insert into users (id, normalized_email, display_name, email_verified_at)
      values ($1, $2, 'Workspace student', now()), ($3, $4, 'Club member without enrolment', now())`,
    [student, `${student}@example.com`, other, `${other}@example.com`]);
    await db.query("insert into club_memberships (user_id, changed_by_user_id) values ($1, $1), ($2, $2)", users);
    await db.query(`insert into sessions (session_token, user_id, expires_at)
      values ($1, $2, now() + interval '1 hour'), ($3, $4, now() + interval '1 hour')`,
    [studentSession, student, otherSession, other]);
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Fixture', $2, current_date, current_date)", [semester, slug]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $2, $3, 'Learning cohort', 'A test cohort', 'ACTIVE', now(),
      now() - interval '2 days', now() - interval '1 day', now() - interval '1 day', now() + interval '6 weeks')`, [cohort, semester, slug]);
    await db.query("insert into cohort_enrolments (id, cohort_id, user_id, created_by_user_id) values ($1, $2, $3, $3)", [randomUUID(), cohort, student]);
    await db.query("insert into tracks (id, slug, name, description, sort_order) values ($1, $2, 'Engineering practice', 'Test track', 80)", [track, slug]);
    await db.query(`insert into roadmaps (id, track_id, slug, title, summary)
      values ($1, $2, $3, 'Public curriculum', 'A test roadmap')`, [roadmap, track, slug]);
    await db.query(`insert into roadmap_revisions (id, roadmap_id, revision_number, status, title_snapshot, summary_snapshot, published_at, published_by_user_id)
      values ($1, $3, 1, 'PUBLISHED', 'Cohort curriculum', 'Pinned for the cohort', now(), $4),
             ($2, $3, 2, 'PUBLISHED', 'Current public curriculum', 'Published for visitors', now(), $4)`,
    [pinned, publicRevision, roadmap, student]);
    await db.query("update roadmaps set current_public_revision_id = $1 where id = $2", [publicRevision, roadmap]);
    await db.query(`insert into roadmap_weeks (id, roadmap_revision_id, week_number, title, objectives, resources)
      values ($1, $2, 1, 'Testing foundations', '["Build a reusable fixture"]', '[]')`, [week, pinned]);
    await db.query(`insert into cohort_roadmaps (id, cohort_id, track_id, roadmap_id, roadmap_revision_id, assigned_by_user_id)
      values ($1, $2, $3, $4, $5, $6)`, [pin, cohort, track, roadmap, pinned, student]);
    await db.query(`insert into club_sessions (id, cohort_roadmap_id, roadmap_revision_id, week_id, title, description,
      status, visibility, starts_at, ends_at, location_or_meeting_link)
      values ($1, $4, $5, $6, 'Upcoming practice', 'Write a fixture', 'PLANNED', 'PUBLISHED', now() + interval '1 day', now() + interval '25 hours', 'Lab 2'),
             ($2, $4, $5, $6, 'Past practice', 'Review a fixture', 'COMPLETED', 'PUBLISHED', now() - interval '12 hours', now() - interval '11 hours', null),
             ($3, $4, $5, $6, 'Unpublished planning notes', 'Private session', 'PLANNED', 'DRAFT', now() + interval '1 hour', now() + interval '2 hours', null)`,
    [upcoming, completed, hidden, pin, pinned, week]);
    await db.query(`insert into assignments (id, session_id, title, lifecycle, publish_at, due_at, max_attempts)
      values ($1, $2, 'Fixture assignment', 'PUBLISHED', now() + interval '1 day', now() + interval '2 days', 1),
             ($3, $2, 'Code exercise', 'PUBLISHED', now() + interval '1 day', now() + interval '3 days', 2)`, [assignment, upcoming, codeAssignment]);
    await db.query(`insert into assignment_revisions (id, assignment_id, state, revision_number, kind, title_snapshot, instructions_json,
      required_deliverables, max_score, published_at)
      values ($1, $2, 'PUBLISHED', 1, 'REPORT', 'Fixture assignment', $3, '["text","pdf"]', 20, now())`, [assignmentRevision, assignment, reportContent]);
    await db.query(`insert into assignment_revisions (id, assignment_id, state, revision_number, kind, title_snapshot, instructions_json,
      required_deliverables, max_score, published_at, allowed_languages, starter_sources)
      values ($1, $2, 'PUBLISHED', 1, 'CODE', 'Code exercise', $3, '["code"]', 20, now(), '["javascript","python"]', $4)`,
    [codeRevision, codeAssignment, reportContent, { javascript: "console.log(1);", python: "print(1)" }]);
    await db.query("update assignments set current_revision_id = $1 where id = $2", [assignmentRevision, assignment]);
    await db.query("update assignments set current_revision_id = $1 where id = $2", [codeRevision, codeAssignment]);
    await db.query(`insert into reports (id, kind, session_id, cohort_id, semester_id, visibility, author_user_id)
      values ($1, 'SESSION', $2, $3, $4, 'COHORT', $5)`, [report, completed, cohort, semester, student]);
    await db.query(`insert into report_revisions (id, report_id, revision_number, state, title, summary, content_json, authored_by_user_id, published_at)
      values ($1, $2, 1, 'PUBLISHED', 'Practice report', 'Review notes', $3, $4, now())`, [reportRevision, report, reportContent, student]);
    await db.query("update reports set current_published_revision_id = $1 where id = $2", [reportRevision, report]);

    await page.goto(`${root}/roadmap`);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`${root}/roadmap`);
    await signedInAs(studentSession);
    await page.goto(`/sign-in?returnTo=${encodeURIComponent(`${root}/roadmap`)}`);
    await page.getByRole("link", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Cohort curriculum", level: 1 })).toBeVisible();
    await expect(page.getByText("Pinned revision 1")).toBeVisible();
    await expect(page.getByText("Build a reusable fixture")).toBeVisible();
    await expect(page.getByText("Current public curriculum")).toHaveCount(0);
    await expect(page.getByText("Unpublished planning notes")).toHaveCount(0);
    expect((await page.goto(`/app/sessions/${hidden}`))?.status()).toBe(404);

    for (const path of [`/app?cohort=${cohort}`, `${root}/assignments`]) {
      await page.goto(path);
      await expect(page.getByText("No assignments released yet.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Next session" })).toHaveAttribute("href", `/app/sessions/${upcoming}`);
      expect(await page.content()).not.toMatch(/Fixture assignment|Code exercise|Unpublished planning notes/);
    }
    await db.query("update assignments set publish_at = now() - interval '1 hour' where session_id = $1", [upcoming]);
    await page.reload();
    await expect(page.getByRole("link", { name: "Fixture assignment" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Code exercise" })).toBeVisible();
    await expect(page.getByText("No assignments released yet.")).toHaveCount(0);

    await page.goto(`/app?cohort=${cohort}`);
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Upcoming practice", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Session details", exact: true })).toHaveAttribute("href", `/app/sessions/${upcoming}`);
    await expect(page.getByRole("heading", { name: "Fixture assignment", exact: true })).toBeVisible();
    const desktop = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(desktop.violations).toEqual([]);

    await page.setViewportSize({ width: 360, height: 800 });
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await menu.press("Enter");
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: "Sessions", exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(`${origin}${root}/sessions`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("combobox", { name: "Schedule", exact: true }).selectOption("past");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.getByRole("link", { name: "Past practice" }).click();
    await page.getByRole("link", { name: "Practice report" }).click();
    await expect(page.getByText("Cohort-only notes")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Practice notes" })).toBeVisible();
    const mobile = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(mobile.violations).toEqual([]);

    await page.goto(`${root}/progress?view=attendance`);
    await expect(page.getByText("Unrecorded", { exact: true })).toBeVisible();
    await page.goto(`${root}/progress`);
    await expect(page.getByText("0 of 2 assignments submitted")).toBeVisible();

    await page.goto(`/app/assignments/${assignment}`);
    await page.getByRole("button", { name: "Start draft" }).click();
    const response = page.getByRole("textbox", { name: "Written response" });
    await response.fill("A saved report response.");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
    await page.reload();
    await expect(response).toHaveValue("A saved report response.");
    const workPath = new URL(page.url()).pathname;
    const submissionId = workPath.split("/").at(-1);
    await db.query(`insert into files (id, uploader_user_id, cohort_id, purpose, intended_resource_type, intended_resource_id,
      storage_key, safe_original_name, mime_type, size_bytes, state)
      values ($1, $2, $3, 'STUDENT_REPORT', 'submission', $4, $5, 'report.pdf', 'application/pdf', 512, 'QUARANTINED')`,
    [pdf, student, cohort, submissionId, `clubiq/files/${pdf}.pdf`]);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "Scanning" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Attach to draft" })).toHaveCount(0);
    await page.getByRole("button", { name: "Finalize submission" }).click();
    await page.getByRole("button", { name: "Confirm submission" }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("attach a ready PDF");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
    await db.query("update files set state = 'READY', content_hash = repeat('a',64) where id = $1", [pdf]);
    await page.getByRole("button", { name: "Check attachment status" }).click();
    await page.getByRole("checkbox", { name: "Attach to draft" }).check();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();

    await db.query("update submissions set version = version + 1 where id = $1", [submissionId]);
    await response.fill("This save conflicts with another version.");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Save failed" })).toBeVisible();
    await expect(response).toHaveValue("This save conflicts with another version.");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Reload saved draft" }).click();
    await expect(response).toHaveValue("A saved report response.");
    await page.getByRole("button", { name: "Finalize submission" }).click();
    await page.getByRole("button", { name: "Confirm submission" }).click();
    await expect(page).toHaveURL(`${origin}/app/submissions/${submissionId}`);
    await expect(page.getByRole("status").filter({ hasText: "Awaiting review" })).toBeVisible();
    await expect(page.getByRole("link", { name: "report.pdf" })).toHaveAttribute("href", `/api/v1/files/${pdf}/download`);
    await db.query("update submissions set status = 'GRADED', final_score = 18, feedback = 'Clear write-up.', graded_at = now() where id = $1", [submissionId]);
    await page.reload();
    await expect(page.getByText("Score 18 / 20")).toBeVisible();
    await expect(page.getByText("Clear write-up.")).toBeVisible();
    await page.goto(`/app/assignments/${assignment}`);
    await expect(page.getByText("You’ve used all available attempts.")).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/app/assignments/${codeAssignment}`);
    await page.getByRole("button", { name: "Start draft" }).click();
    await expect(page.locator(".monaco-editor")).toBeVisible();
    await page.getByRole("button", { name: "Wider code pane" }).click();
    await expect(page.getByRole("button", { name: "Wider code pane" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Use plain textarea" }).click();
    const source = page.getByRole("textbox", { name: "Source code" });
    await expect(source).toHaveValue("console.log(1);");
    await source.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Find a page" })).toHaveCount(0);
    await source.fill("console.log(2);");
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Use plain textarea" }).click();
    await expect(source).toHaveValue("console.log(2);");
    await expect(page.getByText("Manual review only", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit for review" })).toBeEnabled();
    await expect(page.getByRole("button", { name: /Run samples|Run custom input/ })).toHaveCount(0);
    const codeSubmissionId = new URL(page.url()).pathname.split("/").at(-1);
    await db.query(`insert into evaluations (id, assignment_revision_id, submission_id, user_id, kind, language, source_snapshot, custom_input)
      values ($1, $2, $3, $4, 'PRACTICE', 'javascript', 'console.log(2);', '')`, [practice, codeRevision, codeSubmissionId, student]);
    await db.query("insert into evaluation_case_runs (id, evaluation_id, position) values ($1, $2, 1)", [practiceCase, practice]);
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: /^Queued$/ })).toBeVisible();
    expect((await page.request.post(`/api/v1/evaluations/${practice}/refresh`, { headers: { Origin: origin } })).status()).toBe(503);
    await db.query("update evaluations set state = 'RUNNING', started_at = now() where id = $1", [practice]);
    await expect(page.getByRole("status").filter({ hasText: /^Running$/ })).toBeVisible();
    await db.query("update evaluation_case_runs set state = 'PASSED', stdout = '2', cpu_ms = 10, memory_kib = 64 where id = $1", [practiceCase]);
    await db.query("update evaluations set state = 'COMPLETED', completed_at = now() where id = $1", [practice]);
    await expect(page.getByText("Executed · 10 ms · 64 KiB")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();

    // When the calendar is empty the overview can take the owner straight back to their draft.
    await db.query(`update club_sessions set starts_at = now() - interval '2 hours',
      ends_at = now() - interval '1 hour', status = 'COMPLETED' where id = $1`, [upcoming]);
    await db.query("update assignments set due_at = null where id = $1", [codeAssignment]);
    await page.goto(`/app?cohort=${cohort}`);
    const resume = page.getByRole("link", { name: "Continue draft" });
    await expect(resume).toHaveAttribute("href", `/app/assignments/${codeAssignment}/work/${codeSubmissionId}`);
    await expect(page.getByText("No upcoming sessions are scheduled.")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Code exercise" })).toContainText("No deadline");
    const workTitles = page.getByRole("listitem").filter({ hasText: /Fixture assignment|Code exercise/ }).getByRole("heading");
    await expect(workTitles).toHaveText(["Fixture assignment", "Code exercise"]);
    const bar = page.getByRole("progressbar", { name: "Engineering practice assignments submitted" });
    await expect(bar).toHaveAttribute("value", "1");
    await expect(bar).toHaveAttribute("max", "2");
    await resume.click();
    await expect(page.getByRole("heading", { name: "Results", exact: true })).toBeVisible();

    await db.query("update assignments set due_at = (select due_at from assignments where id = $1) where id = $2",
      [assignment, codeAssignment]);
    await page.goto(`/app?cohort=${cohort}`);
    await expect(workTitles).toHaveText(["Code exercise", "Fixture assignment"]);

    // Retrying submitted work must not erase the earlier submission from either count.
    await db.query("update assignments set max_attempts = 2 where id = $1", [assignment]);
    await page.goto(`/app/assignments/${assignment}`);
    await page.getByRole("button", { name: "Start draft" }).click();
    await page.waitForURL(`**/assignments/${assignment}/work/*`);
    await page.goto(`/app?cohort=${cohort}`);
    await expect(bar).toHaveAttribute("value", "1");
    await page.goto(`${root}/progress`);
    await expect(page.getByText("1 of 2 assignments submitted")).toBeVisible();

    await db.query("update club_sessions set status = 'CANCELLED' where id = $1", [upcoming]);
    await page.goto(`/app?cohort=${cohort}`);
    await expect(resume).toHaveCount(0);
    await expect(page.getByRole("link", { name: "All assignments" })).toHaveAttribute("href", `${root}/assignments`);
    await db.query("update club_sessions set status = 'COMPLETED' where id = $1", [upcoming]);

    const peerEnrolment = randomUUID();
    await db.query("insert into cohort_enrolments (id, cohort_id, user_id, created_by_user_id) values ($1, $2, $3, $3)", [peerEnrolment, cohort, other]);
    await signedInAs(otherSession);
    expect((await page.goto(`/app/submissions/${submissionId}`))?.status()).toBe(404);
    expect((await page.goto(workPath))?.status()).toBe(404);
    await db.query("delete from cohort_enrolments where id = $1", [peerEnrolment]);
    await signedInAs(studentSession);

    await db.query("update cohort_enrolments set status = 'COMPLETED', completed_at = now() where cohort_id = $1", [cohort]);
    await page.goto(`/app?cohort=${cohort}`);
    await expect(page.getByText("Read-only learning history")).toBeVisible();
    await expect(resume).toHaveCount(0);
    await page.goto(`${root}/assignments`);
    await expect(page.getByRole("heading", { name: "Fixture assignment" })).toBeVisible();
    await db.query("update cohort_enrolments set status = 'WITHDRAWN', completed_at = null, withdrawn_at = now() where cohort_id = $1", [cohort]);
    expect((await page.reload())?.status()).toBe(404);

    await signedInAs(otherSession);
    expect((await page.goto(`/app/reports/${report}`))?.status()).toBe(404);
    expect((await page.goto(`/app/sessions/${upcoming}`))?.status()).toBe(404);
    await page.goto("/app");
    await expect(page.getByText("You’re a club member but aren’t enrolled in a cohort.")).toBeVisible();
    await page.goto(`/app/members/${student}`);
    await expect(page.getByRole("heading", { name: "Workspace student", level: 1 })).toBeVisible();
    expect(await page.content()).not.toContain(`${student}@example.com`);
  } finally {
    try {
      await db.query("delete from evaluation_case_runs where evaluation_id = $1", [practice]);
      await db.query("delete from evaluations where id = $1", [practice]);
      await db.query("delete from audit_events where actor_user_id = any($1::uuid[])", [users]);
      await db.query("delete from idempotency_records where actor_key = any($1::text[])", [users]);
      await db.query("delete from submission_files where file_id = $1", [pdf]);
      await db.query("delete from files where id = $1", [pdf]);
      await db.query("delete from submissions where assignment_id = any($1::uuid[])", [[assignment, codeAssignment]]);
      await db.query("update reports set current_published_revision_id = null where id = $1", [report]);
      await db.query("delete from report_revisions where report_id = $1", [report]);
      await db.query("delete from reports where id = $1", [report]);
      await db.query("update assignments set current_revision_id = null where id = any($1::uuid[])", [[assignment, codeAssignment]]);
      await db.query("delete from assignment_revisions where assignment_id = any($1::uuid[])", [[assignment, codeAssignment]]);
      await db.query("delete from assignments where id = any($1::uuid[])", [[assignment, codeAssignment]]);
      await db.query("delete from club_sessions where cohort_roadmap_id = $1", [pin]);
      await db.query("delete from cohort_roadmaps where id = $1", [pin]);
      await db.query("delete from roadmap_weeks where id = $1", [week]);
      await db.query("update roadmaps set current_public_revision_id = null where id = $1", [roadmap]);
      await db.query("delete from roadmap_revisions where roadmap_id = $1", [roadmap]);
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
