import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { Pool } from "pg";

test("leader contract records keep document history private and auditable", async ({ page, context, baseURL }) => {
  test.slow();
  const db = new Pool({
    connectionString: process.env.TEST_DATABASE_URL ?? "postgresql://clubiq:clubiq-local-only@127.0.0.1:5434/clubiq",
    connectionTimeoutMillis: 5_000,
  });
  const users = [randomUUID(), randomUUID()];
  const tokens = users.map(() => randomUUID());
  const [leader] = users;
  const files = [randomUUID(), randomUUID()];
  const origin = new URL(baseURL!).origin;
  const logIn = (index: number) => context.addCookies([{ name: "authjs.session-token", url: origin, value: tokens[index] }]);
  const title = `Partnership ${leader.slice(0, 8)}`;
  const note = "Private planning about the partner relationship.";
  const contractTitle = `Workshop agreement ${leader.slice(0, 8)}`;
  const protectedEmail = "contact@example.com";
  const modal = page.getByRole("dialog");

  async function createPartner() {
    await page.getByRole("button", { name: "Add partner" }).click();
    await modal.getByRole("textbox", { name: "Partner name" }).fill(title);
    await modal.getByRole("textbox", { name: "Organisation type" }).fill("Community organisation");
    await modal.getByRole("textbox", { name: "Website (HTTPS)" }).fill("https://example.com");
    await modal.getByRole("textbox", { name: "Contact name" }).fill("Private contact");
    await modal.getByRole("textbox", { name: "Contact email" }).fill(protectedEmail);
    await modal.getByRole("textbox", { name: "Notes" }).fill(note);
    await modal.getByRole("combobox", { name: "Status" }).selectOption("ACTIVE");
    await modal.getByRole("button", { name: "Save partner" }).click();
  }

  async function confirm(trigger: string, action: string) {
    await page.getByRole("button", { name: trigger, exact: true }).click();
    await modal.getByRole("button", { name: action, exact: true }).click();
  }

  try {
    for (const [index, id] of users.entries()) {
      await db.query("insert into users (id, normalized_email, display_name, email_verified_at) values ($1, $2, $3, now())",
        [id, `${id}@example.com`, index ? "Partner test member" : "Partner test leader"]);
      await db.query("insert into club_memberships (user_id, changed_by_user_id, role) values ($1, $2, $3)",
        [id, leader, index ? "MEMBER" : "LEADER"]);
      await db.query("insert into sessions (session_token, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [tokens[index], id]);
    }

    await logIn(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin/partners");
    await createPartner();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    const partnerPath = new URL(page.url()).pathname;
    await expect(page.getByText(protectedEmail)).toBeVisible();

    await page.goto("/admin/partners");
    await createPartner();
    await expect(modal.getByRole("status").filter({ hasText: "Another current partner has the same name" })).toBeVisible();
    await page.goto(partnerPath);

    await page.getByRole("button", { name: "Add contract" }).click();
    await modal.getByRole("textbox", { name: "Contract title" }).fill(contractTitle);
    await modal.getByLabel("Effective date", { exact: true }).fill("2026-01-15");
    await modal.getByLabel("Expiry date", { exact: true }).fill("2026-01-14");
    await modal.getByRole("button", { name: "Save contract" }).click();
    await expect(modal.getByRole("alert")).toHaveText("The expiry date must be on or after the effective date.");
    await modal.getByLabel("Expiry date", { exact: true }).fill("2026-02-14");
    await modal.getByRole("combobox", { name: "Contract owner" }).selectOption(leader);
    await modal.getByRole("textbox", { name: "Renewal note" }).fill("Review the planned workshop schedule.");
    await modal.getByRole("button", { name: "Save contract" }).click();
    await expect(page.getByRole("heading", { name: contractTitle, level: 1 })).toBeVisible();
    const contractPath = new URL(page.url()).pathname;
    const contract = contractPath.split("/").at(-1);
    await expect(page.getByText("Date passed", { exact: false })).toBeVisible();

    const attach = (filename: string) => page.getByRole("button", { name: `Attach ${filename}`, exact: true });
    await expect(page.getByText("New uploads are unavailable", { exact: false })).toBeVisible();
    await db.query(`insert into files (id, uploader_user_id, purpose, intended_resource_type, intended_resource_id,
      storage_key, safe_original_name, mime_type, size_bytes, state, content_hash)
      values ($1, $3, 'CONTRACT_PDF', 'contract', $4, $5, 'first.pdf', 'application/pdf', 2000, 'QUARANTINED', null),
             ($2, $3, 'CONTRACT_PDF', 'contract', $4, $6, 'second.pdf', 'application/pdf', 2200, 'READY', repeat('a',64))`,
    [...files, leader, contract, `clubiq/files/${files[0]}.pdf`, `clubiq/files/${files[1]}.pdf`]);
    await page.reload();
    await expect(attach("first.pdf")).toBeDisabled();
    const blocked = await page.request.post(`/api/v1/admin/contracts/${contract}/documents`, {
      headers: { Origin: origin },
      data: { version: 1, fileId: files[0] },
    });
    expect(blocked.status()).toBe(422);
    await db.query("update files set state = 'READY', content_hash = repeat('b',64), version = 2 where id = $1", [files[0]]);
    await page.getByRole("button", { name: "Check scan status" }).click();
    await attach("first.pdf").click();
    await expect(page.getByText("Added document revision 1.")).toBeVisible();
    await attach("second.pdf").click();
    await expect(page.getByText("Added document revision 2.")).toBeVisible();
    const table = page.getByRole("table", { name: "Contract document versions" });
    await expect(table.getByRole("row").filter({ hasText: "first.pdf" }).getByRole("rowheader")).toHaveText("1");
    await expect(table.getByRole("row").filter({ hasText: "second.pdf" }).getByRole("rowheader")).toHaveText("2");
    await table.getByRole("button", { name: "Download first.pdf" }).click();
    await expect(table.getByRole("alert")).toContainText("unavailable");

    await page.getByRole("button", { name: "Edit contract" }).click();
    await modal.getByRole("textbox", { name: "Description" }).fill("Updated workshop description.");
    await modal.getByRole("button", { name: "Save contract" }).click();
    await expect(page.getByText("Updated workshop description.")).toBeVisible();
    await confirm("Archive contract", "Confirm archive contract");
    await expect(modal.getByRole("link", { name: "Verify your email" })).toHaveAttribute("href", /returnTo=/);
    await db.query("update sessions set authenticated_at = now() where session_token = $1", [tokens[0]]);
    await modal.getByRole("button", { name: "Confirm archive contract" }).click();
    await expect(page.getByText("Archived on", { exact: false })).toBeVisible();
    await expect(table.getByRole("button", { name: "Download first.pdf" })).toBeVisible();
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `contract at ${width}px`).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const a11y = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(a11y.violations).toEqual([]);

    await page.goto(partnerPath);
    await confirm("Archive partner", "Confirm archive partner");
    await expect(page.getByText("Archived on", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: contractTitle })).toBeVisible();
    await page.goto(`/admin/audit?resourceId=${contract}&action=contract.document.attach`);
    await expect(page.getByRole("rowheader", { name: "contract.document.attach" })).toHaveCount(2);
    await page.getByText("Event information", { exact: false }).first().click();
    await expect(page.getByRole("term").filter({ hasText: /^Request ID$/ })).toBeVisible();
    expect(await page.content()).not.toContain(protectedEmail);
    expect(await page.content()).not.toContain(note);

    await logIn(1);
    for (const path of ["/admin/partners", partnerPath, contractPath, "/admin/audit"]) {
      expect((await page.goto(path))?.status()).toBe(404);
      expect(await page.content()).not.toContain(protectedEmail);
    }
    expect((await page.request.get(`/api/v1/files/${files[0]}/download`)).status()).toBe(404);
    expect((await page.request.get(`/api/v1/files/${randomUUID()}/download`)).status()).toBe(404);

    await logIn(0);
    await db.query("update club_memberships set status = 'SUSPENDED' where user_id = $1", [leader]);
    expect((await page.goto(contractPath))?.status()).toBe(404);
    expect((await page.request.get(`/api/v1/files/${files[0]}/download`)).status()).toBe(404);
    await db.query("update sessions set expires_at = now() where session_token = $1", [tokens[0]]);
    await page.goto(contractPath);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(contractPath);
    expect((await page.request.get(`/api/v1/admin/contracts/${contract}`)).status()).toBe(401);
  } finally {
    try {
      await db.query("delete from audit_events where actor_user_id = any($1::uuid[])", [users]);
      await db.query("delete from contract_documents where file_id = any($1::uuid[])", [files]);
      await db.query("delete from files where id = any($1::uuid[])", [files]);
      await db.query("delete from contracts where title = $1", [contractTitle]);
      await db.query("delete from partners where name = $1", [title]);
      await db.query("delete from sessions where user_id = any($1::uuid[])", [users]);
      await db.query("delete from club_memberships where user_id = any($1::uuid[])", [users]);
      await db.query("delete from users where id = any($1::uuid[])", [users]);
    } finally {
      await db.end();
    }
  }
});
