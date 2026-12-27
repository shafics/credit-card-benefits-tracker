import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { gateway, fixtureRequest, fixtureCode } from "./host.mjs";
import { entitlement, protect, unprotect } from "../server/service.mjs";
import { checkOne, jobPath } from "../server/monitor.mjs";

test("daily check needs separate consent, imports an approved credit match once, and erases the feed on stop", async ({
  page,
}) => {
  const config = {
    CARDGUARD_SCHEDULE_KEY: randomBytes(32).toString("hex"),
    CRON_SECRET: randomBytes(32).toString("hex"),
  };
  const restore = Object.fromEntries(
    Object.keys(config).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, config);
  try {
    const g = gateway();
    const btn = (name) => page.getByRole("button", { name, exact: true });
    const click = (name) => btn(name).click();
    const field = (name) => page.getByLabel(name, { exact: true });
    // Fixed clock keeps posting and reporting dates in the same benefit period.
    const date = "2026-12-27";
    const posted = Date.parse(date + "T12:00:00Z") / 1000;
    await page.clock.setFixedTime(new Date(posted * 1000));
    await page.route("**/skills/cards/api", g.route);
    await page.goto("/skills/cards");
    await click("Check my cards");
    await page
      .getByLabel("US card product")
      .selectOption("Costco Anywhere Visa by Citi");
    await click("Add to wallet");
    await click("+ Custom benefit");
    await field("Benefit name").fill("Local shop");
    await field("Maximum monetary value ($)").fill("10");
    await field("Enrolled or activated on").fill("2026-12-01");
    await click("Save");
    await page.locator("summary").filter({ hasText: "Local shop" }).click();
    await click("Record");
    await field("Purchase group").fill("Local supplies");
    await field("Applicable posted date").fill("2026-12-22");
    await field("Amount ($)").fill("15");
    await page.getByLabel("I checked enrollment").check();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Record activity", exact: true })
      .click();
    await click("Connect");
    await click("Start Pro preview");
    await page.getByLabel("I saved this key").check();
    await click("Activate preview");
    await expect(page.getByText("No snapshot yet")).toBeVisible();
    await click("Bank feed");
    await page.getByLabel("SimpleFIN setup token").fill(fixtureCode);
    await page.getByLabel("Allow this service").check();
    await click("Link SimpleFIN");
    await expect(btn("Start daily checks")).toBeDisabled();
    const path = [...g.data.rows.keys()].find((k) => k.startsWith("wallets/"));
    expect(await g.data.read(jobPath(path))).toBeUndefined();
    await page.getByLabel("Allow daily access").check();
    await click("Start daily checks");
    await expect(
      page.getByText("First automatic check pending."),
    ).toBeVisible();
    await expect(btn("Review latest check")).toHaveCount(0);
    expect(await g.data.read(jobPath(path))).toBeDefined();
    let calls = 0;
    const run = () =>
      checkOne({
        store: g.data,
        path,
        protect,
        unprotect,
        entitlement: (r, n, ref) => entitlement(r, n, ref).tier === "Pro",
        request: async (url, options) => {
          calls++;
          const data = await (await fixtureRequest(url, options)).json();
          data.accounts[0].transactions.push({
            posted,
            id: "shop-1",
            amount: "10.00",
            description: "Local shop credit",
          });
          return Response.json(data);
        },
      });
    expect(await run()).toBe("checked");
    expect(await run()).toBe("skipped");
    expect(JSON.stringify([...g.data.rows])).not.toContain("Local shop");
    await click("Refresh monitor");
    await expect(page.getByText(/3 new or changed entries/)).toBeVisible();
    await expect(page.getByText("Local shop credit")).toHaveCount(0);
    await click("Review latest check");
    const credit = page.getByLabel("Local shop credit");
    await expect(credit).not.toBeChecked();
    await expect(page.getByText(/Local shop · credit match/)).toBeVisible();
    const approve = page.getByLabel("Apply unique benefit matches");
    await expect(approve).not.toBeChecked();
    await credit.check();
    await page.getByLabel("Sample Bakery").check();
    await approve.check();
    await click("Import 2 for review");
    const entry = page
      .locator(".row")
      .filter({ hasText: "credit · Local shop" });
    await expect(entry).toHaveCount(1);
    await expect(entry).toContainText("Local supplies");
    await expect(entry).toContainText("statement");
    await expect(
      page.locator(".row").filter({ hasText: "review ·" }),
    ).toContainText("outgoing");
    await expect(page.getByText("Posted", { exact: true })).toBeVisible();
    await click("Connect");
    await click("Review latest check");
    await expect(credit).toBeDisabled();
    await expect(approve).not.toBeChecked();
    await click("Stop daily checks");
    await expect(btn("Start daily checks")).toBeDisabled();
    await expect(btn("Review latest check")).toHaveCount(0);
    await expect(credit).toHaveCount(0);
    expect((await g.data.read(path)).data.watch).toBeUndefined();
    expect(await g.data.read(jobPath(path))).toBeUndefined();
    expect(await run()).toBe("removed");
    expect(calls).toBe(1);
    expect(g.requests.join("")).not.toContain("Local supplies");
    await click("Activity");
    await expect(entry).toHaveCount(1);
  } finally {
    for (const [k, v] of Object.entries(restore)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
