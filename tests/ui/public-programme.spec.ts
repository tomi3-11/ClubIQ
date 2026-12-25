import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { springIntake } from "../../src/shared/programme";

test("Programs separates Friday assessment and Wednesday participation", async ({ page }) => {
  await page.goto("/programs");
  await expect(page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name: "Programs" }))
    .toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Compare tracks" }).click();
  await expect(page.locator("#tracks")).toBeInViewport();
  await expect(page.getByText("Only Friday Studio", { exact: false })).toBeVisible();
  await expect(page.getByText("Final mock interview", { exact: true })).toBeVisible();
  await expect(page.locator("#studio-cohort")).not.toContainText(/cohort cohort/i);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

// These read-only checks exercise the actual published programme when imported.
for (const [day, track] of [["Friday", springIntake.studio], ["Wednesday", springIntake.dsa]] as const) {
  test(`${day} guide exposes each published week, supporting keyboard and direct links`, async ({ page, request, context }) => {
    const response = await request.get(`/api/v1/public/roadmaps/${track.roadmap}`);
    test.skip(response.status() === 404, "Requires the local Spring programme import.");
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();
    expect(data.weeks).toHaveLength(track.weeks);
    await page.goto("/programs");
    await page.getByRole("link", { name: `${day} roadmap` }).click();
    await expect(page).toHaveURL(`/roadmaps/${track.roadmap}`);
    await expect(page.locator('details[id^="week-"]')).toHaveCount(track.weeks);
    for (const week of data.weeks) {
      const row = page.locator(`#week-${week.weekNumber}`);
      const summary = row.locator("summary");
      await expect(summary).toContainText(week.title);
      if (week.weekNumber > 1) await summary.press("Enter");
      await expect(row).toHaveJSProperty("open", true);
      for (const goal of week.objectives) await expect(row).toContainText(goal);
      for (const template of week.templates) {
        for (const line of template.description.split("\n").filter(Boolean)) {
          await expect(row).toContainText(line);
        }
      }
      await summary.press("Space");
      await expect(row).toHaveJSProperty("open", false);
    }
    if (day === "Friday") {
      await page.getByRole("link", { name: /Discovery ·/ }).click();
      await expect(page.locator('details[id^="week-"]')).toHaveCount(3);
      await expect(page.locator("#week-9")).toHaveJSProperty("open", true);
      await page.getByRole("link", { name: "All 12 weeks" }).click();
    } else {
      await expect(page.getByText("No registration required.")).toBeVisible();
      await expect(page.locator("main a[href^='/register/']")).toHaveCount(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const jump = page.getByText("Jump to a week", { exact: true });
    await jump.press("Enter");
    await page.keyboard.press("Escape");
    await expect(jump).toBeFocused();
    await jump.press("Enter");
    await page.getByRole("navigation", { name: "Roadmap weeks" }).getByRole("link").last().press("Enter");
    const last = page.locator(`#week-${track.weeks}`);
    await expect(last.locator("summary")).toBeFocused();
    await context.grantPermissions(["clipboard-write", "clipboard-read"]);
    await last.getByRole("button", { name: "Copy week", exact: false }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(page.url());
    await page.goto("about:blank");
    await page.goto(link);
    await expect(last).toHaveJSProperty("open", true);
    await expect(last.locator("summary")).toBeInViewport();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(scan.violations).toEqual([]);
    }
  });
}
