import { test, expect } from "@playwright/test";
import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
const button = (p, name) => p.getByRole("button", { name, exact: true });
test("Follow a $10 correction from an open gap to verified, exported, reversed and restored", async ({
  page: p,
}) => {
  await p.goto("/skills/cards#recovery-demo");
  const amount = p.getByTestId("verified");
  const click = (name) => button(p, name).click();
  await expect(amount).toHaveText("$0");
  await click("Track missing credit");
  await click("I contacted the issuer");
  await click("Simulate $10 posting");
  await expect(amount).toHaveText("$0");
  await expect(p.locator(".rv-tag")).toHaveText("Posted after contact");
  await click("Secure message confirms $10");
  await expect(amount).toHaveText("$10");
  await p.getByLabel("CardGuard cost ($)").fill("5");
  await click("Compare cost");
  await expect(p.locator(".rv-total")).toContainText(
    "$5 after service fees · 100% return",
  );
  const dl = p.waitForEvent("download");
  await click("Download summary");
  const lines = fs.readFileSync(await (await dl).path(), "utf8");
  expect(lines).toContain("Documented corrections retained $10");
  expect(lines).not.toMatch(/Alex|Sam|Streaming|Subscription|atlas/i);
  await click("Simulate reversal");
  await expect(amount).toHaveText("$0");
  await expect(p.locator(".rv-tag")).toHaveText("Reopened after reversal");
  await click("Undo");
  await expect(amount).toHaveText("$10");
  await p.setViewportSize({ width: 360, height: 780 });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  const report = await new AxeBuilder({ page: p }).analyze();
  expect(
    report.violations
      .filter((x) => ["critical", "serious"].includes(x.impact))
      .map((x) => [x.id, x.nodes.map((y) => y.target)]),
  ).toEqual([]);
});
test("Ordinary credits do not inflate recovery and the monthly summary is filterable", async ({
  page: p,
}) => {
  await p.goto("/skills/cards");
  await button(p, "Try a $10 recovery").click();
  await button(p, "Track missing credit").click();
  await button(p, "Simulate $10 posting").click();
  await expect(p.getByTestId("verified")).toHaveText("$0");
  await expect(p.locator(".rv-tag")).toHaveText("Posted without contact");
  await p.getByLabel("Report period").selectOption("2026-12");
  await expect(p.locator(".recovery-band")).toContainText("2026-12");
  await button(p, "Stop tracking").click();
  await expect(button(p, "Track missing credit")).toHaveCount(0);
});
test("Browser notifications require opt-in, hide private data and deduplicate across pages", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    window.messages = [];
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static async requestPermission() {
          return "granted";
        }
        constructor(title, options) {
          window.messages.push([title, options.body]);
        }
      },
    });
  });
  await p.goto("/skills/cards#rebook");
  await p.getByLabel("Case nickname").fill("PRIVATE_CANARY");
  await p.getByLabel("Case review date").fill("2025-01-15");
  await button(p, "Save to Cases").click();
  await expect(p.locator(".alertbar")).toContainText("1 alert");
  expect(await p.evaluate(() => window.messages)).toEqual([]);
  await button(p, "Enable alerts while open").click();
  await expect(button(p, "Stop browser alerts")).toBeVisible();
  await button(p, "Recovery").click();
  await expect(p.locator(".cg-review")).toContainText("PRIVATE_CANARY");
  await button(p, "Cases").click();
  await button(p, "Stop browser alerts").click();
  expect(await p.evaluate(() => window.messages)).toEqual([
    ["CardGuard review", "Open CardGuard for your private updates."],
  ]);
});
