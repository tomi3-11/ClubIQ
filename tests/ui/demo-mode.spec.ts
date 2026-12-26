import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const origin = process.env.PLAYWRIGHT_BASE_URL ?? "";
test.skip(!["http://127.0.0.1:3200", "http://localhost:3100"].includes(origin), "Requires the local development preview.");

test("limits local role switching to a same-origin form and the three seeded accounts", async ({ request }) => {
  expect((await request.get("/demo-session")).status()).toBe(405);
  const post = (role: string, source: string) => request.post("/demo-session", {
    form: { role }, headers: { Origin: source }, maxRedirects: 0,
  });
  expect((await post("leader", "https://example.org")).status()).toBe(403);
  expect((await post("admin", origin)).status()).toBe(400);
});

test("switches real local sessions, respects role boundaries and clears the session on exit", async ({ page }) => {
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  const toolbar = page.getByRole("group", { name: "Demo role" });
  const choose = async (role: string, url: string) => {
    const button = toolbar.getByRole("button", { name: role, exact: true });
    await button.click();
    await expect(page).toHaveURL(url);
    await expect(button).toHaveAttribute("aria-pressed", "true");
  };
  await page.goto("/");
  await expect(toggle).not.toBeChecked();
  await expect(toolbar).toHaveCount(0);
  await toggle.press("Space");
  await expect(page).toHaveURL("/app");
  await expect(toggle).toBeChecked();
  await page.getByRole("link", { name: "All assignments" }).click();
  await expect(page).toHaveURL(/\/app\/cohorts\/[^/]+\/assignments$/);
  await page.getByRole("link", { name: "Count distinct values" }).click();
  await expect(page).toHaveURL(/\/app\/assignments\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Count distinct values", level: 1 })).toBeVisible();
  await expect(toggle).toBeChecked();
  await choose("Regular", "/app");
  await expect(page.getByRole("main")).toContainText("Friday Studio");
  await page.getByRole("button", { name: "Find a page" }).click();
  await expect(page.getByRole("option")).toHaveCount(3);
  await expect(page.getByRole("option", { name: "Assignments" })).toHaveCount(0);
  await page.getByRole("option", { name: "Account settings" }).click();
  await expect(page).toHaveURL("/account/profile");
  await expect(page.getByText("regular@clubiq.example.test")).toBeVisible();
  await page.goto("/account/profile?workspace=member");
  await expect(page.getByRole("navigation", { name: "Member workspace" }).getByRole("link"))
    .toHaveText(["Overview", "Account settings", "My applications"]);
  await page.goto("/app/reports");
  await expect(page).toHaveURL("/app");
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await page.goto("/");
  await choose("Member", "/app");
  await page.getByRole("button", { name: /Switch cohort/ }).click();
  await page.getByRole("menuitem", { name: /Studio Foundations/ }).click();
  await expect(page.getByText("Read-only learning history")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Read-only learning history")).toBeVisible();
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await page.goto("/app");
  await choose("Leader", "/admin");
  await page.setViewportSize({ width: 360, height: 800 });
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await menu.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await toggle.click();
  await expect(page).toHaveURL("/");
  await expect(toggle).not.toBeChecked();
  await expect(toolbar).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fadmin$/);
});

test("account pages keep the leader's selected workspace across desktop and mobile", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("switch", { name: "Demo mode" }).click();
  await page.getByRole("group", { name: "Demo role" }).getByRole("button", { name: "Leader" }).click();
  const leadership = page.getByRole("navigation", { name: "Leadership workspace" });
  const settings = leadership.getByRole("link", { name: "Account settings" });
  await settings.click();
  await expect(settings).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Account settings");
  await expect(page.getByText("Active leader", { exact: true })).toBeVisible();
  const account = page.getByRole("button", { name: "Account", exact: true });
  await account.press("Enter");
  await page.getByRole("menuitem", { name: "Member workspace" }).click();
  await page.getByRole("navigation", { name: "Member workspace" }).getByRole("link", { name: "Account settings" }).click();
  await expect(page).toHaveURL("/account/profile?workspace=member");
  await expect(leadership).toHaveCount(0);
  for (const width of [1440, 1024, 768, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360 || width === 1440) {
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations).toEqual([]);
    }
  }
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "My applications" }).click();
  await expect(page).toHaveURL("/account/applications?workspace=member");
  await account.press("Enter");
  await page.getByRole("menuitem", { name: "Leadership workspace" }).click();
  await expect(page).toHaveURL("/admin");
});

test("switching roles leaves the underlying login intact for pages and API calls", async ({ page, context }) => {
  // Use a seeded identity as the independent normal session.
  await context.request.post("/demo-session", {
    form: { role: "regular" }, headers: { Origin: origin }, maxRedirects: 0,
  });
  const name = `clubiq.demo-${new URL(origin).port}`;
  const fixture = (await context.cookies()).find(cookie => cookie.name === name);
  expect(fixture).toBeDefined();
  await context.clearCookies({ name });
  await context.addCookies([{ ...fixture!, name: "authjs.session-token" }]);
  const current = async () => (await (await context.request.get("/api/v1/me")).json()).data.user.email;
  await page.goto("/account/applications");
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(page).toHaveURL("/app");
  expect(await current()).toBe("member@clubiq.example.test");
  await page.getByRole("button", { name: "Leader", exact: true }).click();
  await expect(page).toHaveURL("/admin");
  expect(await current()).toBe("leader@clubiq.example.test");
  await toggle.click();
  await expect(page).toHaveURL("/");
  expect(await current()).toBe("regular@clubiq.example.test");
  await expect(page.getByRole("link", { name: "Open ClubIQ" })).toHaveAttribute("href", "/app");
  await toggle.click();
  await expect(page).toHaveURL("/app");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await expect(toggle).not.toBeChecked();
  expect(await current()).toBe("regular@clubiq.example.test");
});

test("fits all four shells and exposes keyboard navigation at phone and desktop widths", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  for (const [role, path] of [["Off", "/"], ["Member", "/app"], ["Regular", "/app"], ["Leader", "/admin"]]) {
    if (role === "Member") await toggle.click();
    else if (role !== "Off") await page.getByRole("group", { name: "Demo role" }).getByRole("button", { name: role }).click();
    await expect(page).toHaveURL(path);
    if (role !== "Off") await expect(page.getByRole("group", { name: "Demo role" })
      .getByRole("button", { name: role })).toHaveAttribute("aria-pressed", "true");
    for (const width of [320, 360, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), role).toBeLessThanOrEqual(width);
      if (width === 1920 && role !== "Off") {
        const sidebar = page.locator("aside").filter({ has: page.getByRole("navigation", { name: /workspace/ }) });
        expect(await sidebar.evaluate(el => el.getBoundingClientRect().left)).toBe(0);
        expect(await page.getByRole("banner").evaluate(el => el.getBoundingClientRect().right)).toBe(width);
        expect(await page.getByRole("main").evaluate(el => el.clientWidth)).toBeLessThanOrEqual(1440);
      }
      if (width === 360 || width === 1440) {
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(results.violations, role).toEqual([]);
      }
    }
  }
  await toggle.click();
});

test("the compact sidebar and page finder keep keyboard focus, role and cohort scope", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  await toggle.click();
  await expect(page).toHaveURL("/app");
  const member = page.getByRole("navigation", { name: "Member workspace" });
  const assignments = member.getByRole("link", { name: "Assignments", exact: true });
  const path = await assignments.getAttribute("href");
  expect(path).toMatch(/^\/app\/cohorts\/[^/]+\/assignments$/);
  const width = await member.evaluate(node => node.clientWidth);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.reload();
  const expand = page.getByRole("button", { name: "Expand sidebar" });
  await expect(expand).toBeVisible();
  expect(await member.evaluate(node => node.clientWidth)).toBeLessThan(width);
  await expect(assignments).toBeVisible();
  await expand.press("Control+k");
  const field = page.getByRole("combobox", { name: "Find a page" });
  await expect(field).toBeFocused();
  await expect(page.getByRole("option", { name: "Audit" })).toHaveCount(0);
  await field.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Roadmap" })).toHaveAttribute("aria-selected", "true");
  await field.fill("missing page");
  await expect(page.getByText("No pages match.", { exact: false })).toBeVisible();
  await field.press("Escape");
  await expect(expand).toBeFocused();

  const find = page.getByRole("button", { name: "Find a page" });
  await find.click();
  await field.fill("ASSIGN");
  await expect(page.getByRole("option", { name: "Assignments" })).toHaveAttribute("href", path!);
  await field.press("Enter");
  await expect(page).toHaveURL(path!);
  await expect(assignments).toHaveAttribute("aria-current", "page");
  await expand.click();
  await page.getByRole("group", { name: "Demo role" }).getByRole("button", { name: "Leader" }).click();
  await expect(page).toHaveURL("/admin");
  const queue = await page.getByRole("navigation", { name: "Leadership workspace" })
    .getByRole("link", { name: "Applications", exact: true }).getAttribute("href");
  await page.setViewportSize({ width: 360, height: 740 });
  await find.click();
  await expect(page.getByRole("option", { name: "Applications", exact: true })).toHaveAttribute("href", queue!);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations).toEqual([]);
  await field.fill("audit");
  await page.getByRole("option", { name: "Audit" }).click();
  await expect(page).toHaveURL("/admin/audit");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 600 });
  const audit = page.getByRole("navigation", { name: "Leadership workspace" }).getByRole("link", { name: "Audit" });
  await expect(audit).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(audit).toBeInViewport({ ratio: 1 });
  await audit.hover();
  const label = audit.getByText("Audit", { exact: true });
  await expect(label).toHaveCSS("opacity", "1");
  await expect(label).toBeInViewport({ ratio: 1 });
  await toggle.click();
  await expect(page).toHaveURL("/");
});

test("reflows workspace navigation at double text size and restores focus when the viewport changes", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Demo mode" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
  const style = await page.addStyleTag({ content: "html { font-size: 200% }" });
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole("button", { name: /Switch cohort/ })).toBeVisible();
  }
  await page.getByRole("button", { name: "Menu", exact: true }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await style.evaluate(node => { node.parentNode?.removeChild(node); });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeFocused();
  await toggle.click();
  await expect(page).toHaveURL("/");
});
