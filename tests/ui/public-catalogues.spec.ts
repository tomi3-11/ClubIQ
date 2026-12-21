import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("opens and cross-links the public catalogues", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "View roadmaps" }).click();
  await expect(page).toHaveURL(/\/roadmaps$/);
  await expect(page.getByRole("heading", { name: "Roadmaps", level: 1 })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name: "Roadmaps", exact: true })).toHaveAttribute("aria-current", "page");

  await page.getByRole("link", { name: "View cohorts" }).click();
  await expect(page).toHaveURL(/\/cohorts$/);
  await expect(page.getByRole("heading", { name: "Cohorts", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Applications open", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name: "Cohorts", exact: true })).toHaveAttribute("aria-current", "page");
});

test("mobile public navigation opens and links to a catalogue", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/cohorts");

  const navigation = page.getByRole("navigation", { name: "Public navigation" });
  const menu = navigation.getByRole("button", { name: "Menu" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await navigation.getByRole("link", { name: "Roadmaps" }).click();

  await expect(page).toHaveURL(/\/roadmaps$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Roadmaps", level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("shows published curriculum, opens a linked week, and filters open cohorts", async ({ page }) => {
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const author = randomUUID();
  const track = randomUUID();
  const roadmap = randomUUID();
  const revision = randomUUID();
  const week = randomUUID();
  const semester = randomUUID();
  const openCohort = randomUUID();
  const draftCohort = randomUUID();
  const suffix = roadmap.slice(0, 8);
  const title = `Algorithms Workshop ${suffix}`;
  const slug = `fixture-roadmap-${suffix}`;

  try {
    await db.query("insert into users (id, display_name, normalized_email, email_verified_at) values ($1, 'Fixture', $2, now())",
      [author, `${author}@example.com`]);
    await db.query("insert into tracks (id, slug, name, description, sort_order) values ($1, $2, 'Algorithms', 'Practice problems', 50)",
      [track, `fixture-track-${suffix}`]);
    await db.query("insert into roadmaps (id, track_id, slug, title, summary) values ($1, $2, $3, $4, 'Learn by practice')",
      [roadmap, track, slug, title]);
    await db.query(`insert into roadmap_revisions
      (id, roadmap_id, revision_number, status, title_snapshot, summary_snapshot, published_at, published_by_user_id)
      values ($1, $2, 1, 'PUBLISHED', $3, 'Learn by practice', now(), $4)`, [revision, roadmap, title, author]);
    await db.query("update roadmaps set current_public_revision_id = $1 where id = $2", [revision, roadmap]);
    await db.query(`insert into roadmap_weeks (id, roadmap_revision_id, week_number, title, objectives, resources)
      values ($1, $2, 1, 'Foundations', '["Write a test"]', '[]'),
             ($3, $2, 2, 'Searching', '["Compare search strategies"]', '[]')`, [randomUUID(), revision, week]);
    await db.query("insert into semesters (id, name, slug, start_date, end_date) values ($1, 'Fixture', $2, current_date, current_date)",
      [semester, `fixture-semester-${suffix}`]);
    await db.query(`insert into cohorts (id, semester_id, slug, name, public_description, lifecycle, published_at,
      registration_enabled, registration_opens_at, registration_closes_at, starts_at, ends_at)
      values ($1, $3, $4, $5, 'Open cohort fixture', 'UPCOMING', now(), true, now() - interval '1 day', now() + interval '3 days', now(), now() + interval '30 days'),
             ($2, $3, $6, $7, 'Private draft fixture', 'DRAFT', null, true, now() - interval '1 day', now() + interval '3 days', now(), now() + interval '30 days')`,
    [openCohort, draftCohort, semester, `open-${suffix}`, `Open cohort ${suffix}`, `draft-${suffix}`, `Draft cohort ${suffix}`]);

    await page.goto("/roadmaps");
    await page.getByRole("link", { name: `Explore ${title}` }).click();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(`${title} | ClubIQ`);
    await expect(page.getByText("Compare search strategies")).toBeHidden();
    await page.getByRole("navigation", { name: "Roadmap weeks" }).getByRole("link", { name: "Week 2 Searching" }).click();
    await expect(page).toHaveURL(/#week-2$/);
    await expect(page.getByText("Compare search strategies")).toBeVisible();
    await expect(page.locator("#week-2")).toHaveCSS("border-radius", "20px");
    expect((await page.goto("/roadmaps/unknown-fixture"))?.status()).toBe(404);

    await page.goto("/cohorts");
    await page.getByRole("link", { name: "Applications open", exact: true }).click();
    await expect(page).toHaveURL(/registration=open/);
    await expect(page.getByRole("heading", { name: `Open cohort ${suffix}` })).toBeVisible();
    await expect(page.getByRole("heading", { name: `Draft cohort ${suffix}` })).toHaveCount(0);
  } finally {
    try {
      await db.query("delete from cohorts where id = any($1::uuid[])", [[openCohort, draftCohort]]);
      await db.query("delete from semesters where id = $1", [semester]);
      await db.query("delete from roadmap_weeks where roadmap_revision_id = $1", [revision]);
      await db.query("update roadmaps set current_public_revision_id = null where id = $1", [roadmap]);
      await db.query("delete from roadmap_revisions where id = $1", [revision]);
      await db.query("delete from roadmaps where id = $1", [roadmap]);
      await db.query("delete from tracks where id = $1", [track]);
      await db.query("delete from users where id = $1", [author]);
    } finally {
      await db.end();
    }
  }
});
