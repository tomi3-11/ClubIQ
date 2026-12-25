import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const response = await page.goto("/design-system");
  test.skip(Boolean(process.env.PLAYWRIGHT_BASE_URL) && response?.status() === 404, "Development-only gallery.");
  await expect(page.getByRole("heading", { name: "Design system", level: 1 })).toBeVisible();
});

async function expectNoPageOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
}

for (const width of [320, 360, 390, 600, 720, 768, 1024, 1280, 1440]) {
  test(`fits a ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await expectNoPageOverflow(page);
    const target = await page.getByRole("button", { name: "Open dialog" }).boundingBox();
    expect(target?.height).toBeGreaterThanOrEqual(44);
  });
}

test("uses the published palette, public typeface and separate workspace body type", async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".public-type .public-lead").first()).toHaveCSS("font-family", '"Space Grotesk", Arial, sans-serif');
  await expect(page.getByRole("link", { name: "Typography" })).toHaveCSS("font-family", '"Space Grotesk", Arial, sans-serif');
  await expect(page.getByLabel("Email address")).toHaveCSS("font-family", /Inter Variable/);
  const swatches = await page.locator("[data-token]").evaluateAll(elements => elements.map(element => ({
    actual: getComputedStyle(element).getPropertyValue("--" + element.getAttribute("data-token")).trim().toUpperCase(),
    expected: element.closest("dt")?.nextElementSibling?.textContent,
  })));
  expect(swatches).toHaveLength(7);
  for (const { actual, expected } of swatches) expect(actual).toEqual(expected);
});

test("supports enlarged text and respects reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await expectNoPageOverflow(page);
  const durationSeconds = await page.locator(".ui-spin").evaluate((element) => Number.parseFloat(getComputedStyle(element).animationDuration));
  expect(durationSeconds).toBeLessThan(0.001);
});

test("shows a high-contrast keyboard focus outline on canvas and forest", async ({ page }) => {
  await page.keyboard.press("Tab");
  for (const name of ["Components", "View feedback states"]) {
    const link = page.getByRole("link", { name });
    await link.focus();
    await expect(link).toHaveCSS("outline-width", "3px");
    const contrast = await link.evaluate((element) => {
      function luminance(color: string) {
        const rgb = color.match(/[\d.]+/g)?.slice(0, 3).map((component) => {
          const srgb = Number(component) / 255;
          return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
        });
        if (!rgb || rgb.length !== 3) throw new Error("Expected an sRGB color.");
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
      }
      let surface = element.parentElement;
      while (surface && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") surface = surface.parentElement;
      if (!surface) throw new Error("Missing surrounding surface.");
      const outline = luminance(getComputedStyle(element).outlineColor);
      const background = luminance(getComputedStyle(surface).backgroundColor);
      return (Math.max(outline, background) + 0.05) / (Math.min(outline, background) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(3);
  }
});

test("supports skip navigation, keyboard tabs, and the ordered accordion", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const weeks = page.getByRole("tab", { name: "Weeks" });
  const overview = page.getByRole("tab", { name: "Overview" });
  await weeks.focus();
  await page.keyboard.press("ArrowRight");
  await expect(overview).toBeFocused();
  await expect(weeks).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(overview).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("progressbar", { name: /Weeks reviewed/ })).toHaveAttribute("value", "1");

  await weeks.click();
  const first = page.getByRole("button", { name: /Define the project/ });
  const second = page.getByRole("button", { name: /Review the design/ });
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(second).toBeFocused();
  await page.keyboard.press("Space");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(first).toHaveAttribute("aria-expanded", "false");
});

test("traps and restores dialog focus and fits the drawer on phones", async ({ page }) => {
  const openDialog = page.getByRole("button", { name: "Open dialog" });
  await openDialog.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Dialog example" });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole("button", { name: "Close dialog" });
  const done = dialog.getByRole("button", { name: "Done" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(done).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(openDialog).toBeFocused();

  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Open drawer" }).click();
  const drawer = page.getByRole("dialog", { name: "Drawer example" });
  expect((await drawer.boundingBox())?.width).toBe(360);
  await drawer.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Open drawer" })).toBeFocused();
});

test("associates field help and validation errors and announces the example outcome", async ({ page }) => {
  const email = page.getByRole("textbox", { name: "Email address" });
  await expect(email).toHaveAccessibleDescription("Required for this example.");
  await page.getByRole("button", { name: "Validate form" }).click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Required for this example. Enter an email address.");
  await email.fill("member@example.org");
  await page.getByRole("button", { name: "Validate form" }).click();
  await expect(page.getByText("Example form passed validation.")).toBeVisible();
  await expect(email).not.toHaveAttribute("aria-invalid", "true");
});

test("filters, sorts, paginates, and operates row actions with the keyboard", async ({ page }) => {
  const table = page.getByRole("table", { name: "Example curriculum entries" });
  const title = table.getByRole("columnheader", { name: /title/i });
  await expect(title).toHaveAttribute("aria-sort", "ascending");
  await table.getByRole("button", { name: "Sort by title" }).click();
  await expect(title).toHaveAttribute("aria-sort", "descending");
  await expect(table.getByRole("rowheader").first()).toHaveText("Retrospective");

  const actions = table.getByRole("button", { name: "Actions for Retrospective" });
  await actions.press("Enter");
  const item = page.getByRole("menuitem", { name: "Show details" });
  await expect(item).toBeFocused();
  await item.press("Enter");
  await expect(page.getByText("Selected entry: Retrospective, week 5.")).toBeVisible();
  await expect(actions).toBeFocused();

  await page.getByRole("button", { name: "Next results" }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(2);
  await page.getByRole("button", { name: "Previous results" }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(3);

  await page.getByRole("button", { name: "Archived" }).click();
  await expect(page.getByText("No entries match this filter.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next results" })).toBeDisabled();
  await page.getByRole("button", { name: "Clear filter" }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(3);
});

test("validates file selection and distinguishes selection, verification and readiness", async ({ page }) => {
  const picker = page.getByLabel("Choose an attachment");
  await picker.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") });
  await expect(picker).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/Choose a file in one of these formats/)).toBeVisible();
  await picker.setInputFiles({ name: "sample.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.getByText("sample.pdf")).toBeVisible();
  await expect(page.getByText("Selected", { exact: true })).toBeVisible();
  await expect(picker).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Remove selected file" }).click();
  await expect(page.getByText("sample.pdf")).toBeHidden();
  await expect(picker).toBeFocused();

  const tabs = page.getByRole("tablist", { name: "Upload state previews" });
  const panel = page.getByRole("tabpanel", { name: "Verifying" });
  await expect(panel.getByText("Verifying", { exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: "Ready" }).click();
  await expect(page.getByRole("tabpanel", { name: "Ready" }).getByText("Ready", { exact: true })).toBeVisible();
  await tabs.getByRole("tab", { name: "Failed" }).click();
  const failed = page.getByRole("tabpanel", { name: "Failed" });
  await expect(failed.getByRole("alert")).toContainText("File verification failed.");
  await expect(failed.getByLabel("Example attachment")).toHaveAccessibleDescription(/File verification failed/);
});

for (const width of [360, 1440]) {
  test(`passes axe checks at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const axe = () => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect((await axe()).violations).toEqual([]);
    await page.getByRole("button", { name: "Open dialog" }).click();
    expect((await axe()).violations).toEqual([]);
  });
}
