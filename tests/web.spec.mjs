import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
const url = "/skills/cards";
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const click = (p, name) => btn(p, name).click();
const fill = (p, name, v) => p.getByLabel(name, { exact: true }).fill(v);
const openDemo = async (p) => {
  await p.goto(url + "#demo");
  await expect(p.getByText("−$68", { exact: true })).toBeVisible();
};
test("value, scenario and undo, proof, export, resolution", async ({
  page: p,
}) => {
  await p.goto(url);
  await expect(p.getByText(/credit saved this household/)).toContainText("$12");
  await click(p, "Try the example");
  for (let text of ["$115", "$27", "−$68", "$10"])
    await expect(p.locator(".metrics")).toContainText(text);
  await p.getByRole("slider").fill("20");
  await expect(p.locator(".metrics")).toContainText("−$88");
  await click(p, "Undo");
  await expect(p.locator(".metrics")).toContainText("−$68");
  await p.locator(".row").filter({ hasText: "Streaming" }).first().click();
  const file = p.waitForEvent("download");
  await click(p, "Download packet");
  const data = fs.readFileSync(await (await file).path(), "utf8");
  expect(data).toContain("remaining $10");
  expect(data).not.toContain("Alex");
  await click(p, "Record resolution");
  await fill(p, "Applicable posted date", "2026-12-20");
  await click(p.getByRole("dialog"), "Record activity");
  await expect(p.locator(".metrics")).toContainText("−$58");
  await expect(p.locator(".metrics")).toContainText("$125");
  await expect(p.locator(".metrics")).toContainText("$0");
  await click(p, "Reset example");
  await click(p, "Wallet");
  await click(p, "Edit coverage");
  await fill(p, "Through", "2026-12-05");
  await click(p, "Update account");
  await click(p, "Today");
  await expect(p.getByText("Check statement").first()).toBeVisible();
  await click(p, "Exit example");
  await expect(btn(p, "Try the example")).toBeVisible();
});
test("CSV reimport, sensitive fields, ambiguous review and safe export", async ({
  page: p,
}) => {
  await openDemo(p);
  const requests = [],
    logs = [];
  p.on("request", (r) => {
    if (!r.url().endsWith("/worker.js") && !r.url().startsWith("blob:"))
      requests.push(r.url());
  });
  p.on("console", (e) => logs.push(e.text()));
  const choose = async (buffer) => {
    await click(p, "Import CSV");
    await p
      .locator("[type=file]")
      .setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer });
  };
  await choose(fs.readFileSync("examples/activity.csv"));
  await click(p, "Preview import");
  await expect(p.getByText("0 new · 10 duplicates")).toBeVisible();
  await click(p, "Apply import");
  await choose(
    Buffer.from(
      'date,description,amount\n2026-12-10,"=CANARY,1234567890123456",-8.99',
    ),
  );
  await p.getByLabel("Amount convention").selectOption("positive");
  await click(p, "Preview import");
  await expect(p.getByRole("dialog")).toContainText("1 new");
  await click(p, "Apply import");
  await click(p, "Activity");
  await expect(p.getByText("review · Household")).toBeVisible();
  const download = p.waitForEvent("download");
  await click(p, "Redacted CSV");
  expect(fs.readFileSync(await (await download).path(), "utf8")).not.toContain(
    "CANARY",
  );
  expect(JSON.stringify(logs)).not.toContain("CANARY");
  expect(requests).toEqual([]);
  expect(
    await p.evaluate(() => [localStorage.length, sessionStorage.length]),
  ).toEqual([0, 0]);
  await p.getByText("review · Household").click();
  await p
    .getByRole("combobox", { name: "Event", exact: true })
    .selectOption("ignored");
  await click(p, "Save changes");
  await expect(p.getByText("ignored · Household")).toBeVisible();
});
test("personal setup, certificate, calendar, custom benefit, backup and restore", async ({
  page: p,
}) => {
  await p.goto(url);
  await click(p, "Check my cards");
  await p
    .getByLabel("US card product")
    .selectOption("Costco Anywhere Visa by Citi");
  await fill(p, "Cardholders sharing this account", "Lee, Bea");
  await click(p, "Add to wallet");
  await p
    .locator("summary")
    .filter({ hasText: "Card reward certificate" })
    .click();
  let dl = p.waitForEvent("download");
  await click(p, "Save reminder");
  expect(fs.readFileSync(await (await dl).path(), "utf8")).toContain("1231");
  await click(p, "Record");
  await fill(p, "Purchase group", "Rewards");
  await fill(p, "Amount ($)", "88.20");
  await click(p.getByRole("dialog"), "Record activity");
  await click(p, "Activity");
  await p.locator(".row").filter({ hasText: "Issued" }).last().click();
  await click(p, "Record resolution");
  await fill(p, "Amount ($)", "88.20");
  await click(p.getByRole("dialog"), "Record activity");
  await expect(p.getByText("Redeemed", { exact: true })).toBeVisible();
  await click(p, "Wallet");
  await click(p, "+ Custom benefit");
  await fill(p, "Benefit name", "Local shop");
  await fill(p, "Maximum monetary value ($)", "10");
  await fill(p, "Minimum qualifying spend ($)", "60");
  await p.getByLabel("Spend requirement").selectOption("single");
  await p
    .getByLabel("Start counting the posting window from")
    .selectOption("expiry");
  await fill(p, "Issuer posting window in calendar days", "20");
  await fill(p, "Last usable date", "2027-02-01");
  await click(p, "Save");
  await expect(p.getByText(/Local shop · month/)).toBeVisible();
  await click(p, "Save backup");
  await fill(p, "Backup passphrase", "fixture only 9234");
  dl = p.waitForEvent("download");
  await click(p, "Download encrypted backup");
  let path = await (await dl).path();
  const restore = async (pass) => {
    await fill(p, "Backup passphrase", pass);
    await p.locator("[type=file]").setInputFiles(path);
  };
  await restore("wrong pass phrase");
  await expect(p.getByText(/Cannot open backup/)).toBeVisible();
  await click(p, "Close");
  await expect(p.getByText(/Local shop · month/)).toBeVisible();
  await click(p, "Privacy");
  await click(p, "Clear workspace");
  await click(p, "Confirm clear");
  await click(p, "Restore backup");
  await restore("fixture only 9234");
  await click(p, "Replace and restore");
  await click(p, "Wallet");
  await expect(p.getByText(/Local shop · month/)).toBeVisible();
  await p.locator("summary").filter({ hasText: "Local shop" }).click();
  await expect(p.getByText(/Minimum .60 on one charge/)).toContainText(
    "20 days from 2027-02-01",
  );
  await click(p, "Renewal");
  const inputs = p.locator("main input");
  for (let i = 0; i < 6; i++)
    await inputs.nth(i).fill(String([240, 95, 150, 50, 50, 0][i]));
  await expect(p.getByText(/changes projected savings/)).toContainText("$45");
});
test("keyboard, layout and accessibility", async ({ page: p }) => {
  await p.goto(url);
  // The deferred React entry can commit after the load event in WebKit.
  // Only start the keyboard walk after the actual controls are present.
  await expect(btn(p, "depthfirst. CardGuard home")).toBeVisible();
  await expect(btn(p, "Check my cards")).toBeEnabled();
  await p.keyboard.press("Tab");
  await expect(btn(p, "depthfirst. CardGuard home")).toBeFocused();
  for (const name of [
    "Home",
    "Try the example",
    "Wallet",
    "Activity",
    "Renewal",
    "Privacy",
  ]) {
    if (name !== "Home") await click(p, name);
    for (let width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
    const report = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    ).toEqual([]);
  }
});
