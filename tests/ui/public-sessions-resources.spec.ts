import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { springIntake } from "../../src/shared/programme";

async function checkAccessibility(page: Page) {
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(scan.violations).toEqual([]);
}

for (const name of ["Sessions", "Resources"]) {
  test(`${name} supports narrow screens and an empty catalogue`, async ({ page, request }) => {
    await page.goto(`/${name.toLowerCase()}`);
    await expect(page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name }))
      .toHaveAttribute("aria-current", "page");
    await expect(page.locator("main a[download], main a[href^='/app/'], main a[href^='/admin/']")).toHaveCount(0);
    const roadmap = await request.get(`/api/v1/public/roadmaps/${springIntake.studio.roadmap}`);
    if (roadmap.status() === 404 && (await request.get(`/api/v1/public/roadmaps/${springIntake.dsa.roadmap}`)).status() === 404) {
      await expect(page.getByRole("heading", { name: /No published/ })).toBeVisible();
    }
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390 || width === 1440) await checkAccessibility(page);
    }
  });
}

test.describe("Published Spring programme", () => {
  test.beforeEach(async ({ request }) => {
    for (const track of [springIntake.studio, springIntake.dsa]) {
      const response = await request.get(`/api/v1/public/roadmaps/${track.roadmap}`);
      test.skip(response.status() === 404, "Requires the local Spring programme import.");
      expect(response.ok()).toBeTruthy();
    }
  });

  test("filters the semester, opens details and reaches the selected week", async ({ page }) => {
    await page.goto("/sessions");
    const rows = page.locator("main details button");
    await expect(rows).toHaveCount(22);
    await expect(rows.first()).toContainText("Wed, 13 Jan");
    await expect(rows.nth(1)).toContainText("Fri, 15 Jan");
    const filters = page.getByRole("navigation", { name: "Filter sessions" });
    await filters.getByText("Friday Studio").click();
    await expect(rows).toHaveCount(12);
    await expect(rows.last()).toContainText("Fri, 2 Apr");
    await filters.getByText("LeetCode and DSA").click();
    await expect(rows).toHaveCount(10);
    await expect(page.locator("main a[href^='/register/']")).toHaveCount(0);
    await page.reload();
    await expect(rows).toHaveCount(10);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("link", { name: "Semester schedule" }).click();
    await expect(page.locator("#schedule")).toBeInViewport();
    await page.locator("summary").last().press("Enter");
    await rows.last().press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("No registration required");
    await expect(dialog).toContainText("Mock interviews and integration");
    await checkAccessibility(page);
    await page.keyboard.press("Escape");
    await expect(rows.last()).toBeFocused();
    await rows.last().press("Space");
    await dialog.getByRole("link").click();
    await expect(page).toHaveURL(`/roadmaps/${springIntake.dsa.roadmap}#week-10`);
    await expect(page.locator("#week-10")).toHaveJSProperty("open", true);
  });

  test("combines resource filters, resets and opens a guide with the keyboard", async ({ page }) => {
    await page.goto("/resources");
    const search = page.getByRole("searchbox");
    const category = page.getByRole("combobox", { name: "Category" });
    await expect(page.getByRole("article")).toHaveCount(9);
    await category.selectOption("Technical");
    await search.fill("interview");
    await expect(page.getByRole("heading", { name: "No matching resources" })).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(search).toHaveValue("");
    await expect(category).toHaveValue("");
    await search.fill("  api Contract ");
    await expect(page.getByRole("article")).toHaveCount(1);
    const read = page.getByRole("button", { name: /Read guide/ });
    await read.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("POST /tasks");
    await checkAccessibility(page);
    await page.keyboard.press("Escape");
    await expect(read).toBeFocused();
    await read.press("Enter");
    await dialog.getByRole("link").click();
    await expect(page).toHaveURL(`/roadmaps/${springIntake.studio.roadmap}#week-3`);
    await expect(page.locator("#week-3")).toHaveJSProperty("open", true);
  });
});
