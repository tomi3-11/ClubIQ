import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function checkAccessibility(page: Page) {
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(scan.violations).toEqual([]);
}

for (const route of ["/community", "/partners"]) {
  test(`${route} stays public and fits mobile through desktop`, async ({ page }) => {
    const privateRequests: string[] = [];
    page.on("request", request => {
      if (/\/api\/v1\/(admin|partners|contracts|reports|members)\b/.test(request.url())) privateRequests.push(request.url());
    });
    await page.goto(route);
    const main = page.getByRole("main");
    await expect(main.locator("a[download], a[href^='mailto:'], a[href^='tel:'], a[href^='/admin'], a[href^='/app/']")).toHaveCount(0);
    await expect(main).not.toContainText(/@|\.pdf|\.docx|\+254/);
    await expect(main.locator("#studio-cohort")).toBeVisible();
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390 || width === 1440) await checkAccessibility(page);
    }
    expect(privateRequests).toEqual([]);
  });
}

test("the community links connect the projects, industry history and ways to contribute", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  await footer.getByRole("link", { name: "Student projects" }).click();
  await expect(page.locator("#projects")).toBeInViewport();
  const projects = page.getByRole("region", { name: "Three ideas for everyday problems." });
  await expect(projects.getByRole("article")).toHaveCount(3);
  await expect(projects).toContainText("Kasi na Maono");
  await expect(page.getByRole("main")).toContainText("179 students");
  await expect(page.getByRole("main")).toContainText("KES 225,000");
  await page.getByRole("link", { name: "Explore ways to contribute" }).click();
  await expect(page).toHaveURL("/partners");
  await page.getByRole("link", { name: "See past industry experiences" }).click();
  await expect(page.locator("#industry")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Nairobi DevFest" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Public navigation" }).getByRole("link", { name: "Partners" }).click();
  await expect(page).toHaveURL("/partners");
});

test("contribution drafts are editable, copyable and discarded on close", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/partners");
  const dialog = page.getByRole("dialog");
  const proposal = dialog.getByRole("textbox", { name: "Your proposal" });
  const submissions: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST") submissions.push(request.url());
  });
  for (const [action, content] of [
    ["Draft a proposal", "engineering challenge"],
    ["Draft a mentoring offer", "pull request"],
    ["Describe a resource", "tool or environment"],
    ["Outline a workshop", "hands-on workshop"],
    ["Offer project feedback", "review a student project idea"],
  ]) {
    const trigger = page.getByRole("button", { name: action });
    await trigger.press("Enter");
    await expect(proposal).toHaveValue(new RegExp(content));
    if (action === "Draft a proposal") await checkAccessibility(page);
    await proposal.fill("A short offer for the team.");
    await dialog.getByRole("button", { name: "Copy proposal" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Proposal copied.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("A short offer for the team.");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(proposal).toHaveValue(new RegExp(content));
    await dialog.getByRole("button", { name: "Close dialog" }).click();
  }
  expect(submissions).toEqual([]);
});
