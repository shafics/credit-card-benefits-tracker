import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gateway, fixtureCode } from "./host.mjs";
const base = "/skills/cards";
const btn = (p, name) => p.getByRole("button", { name, exact: true });
const click = (p, name) => btn(p, name).click();
const live = async (p, g) => {
  await p.route("**/skills/cards/api", g.route);
  await p.goto(base);
};
async function starter(p) {
  await click(p, "Check my cards");
  await p
    .getByLabel("US card product")
    .selectOption("Costco Anywhere Visa by Citi");
  await p.getByLabel("Cardholders sharing").fill("Lee, Bea Test Canary");
  await click(p, "Add to wallet");
  await click(p, "Connect");
  await click(p, "Start Pro preview");
  await expect(btn(p, "Activate preview")).toBeDisabled();
  const key = await p.getByLabel("New private sync key").inputValue();
  await p.getByLabel("I saved this key").check();
  await click(p, "Activate preview");
  await expect(p.getByText("No snapshot yet")).toBeVisible();
  return key;
}
const push = async (p) => {
  await p.getByLabel("Upload my full wallet").check();
  await click(p, "Save to cloud");
};
test("two devices unlock, resolve conflicts, downgrade, delete and lock without sending the key", async ({
  page: p,
  browser,
}) => {
  const g = gateway();
  await live(p, g);
  const key = await starter(p);
  await push(p);
  await expect(p.getByText("Encrypted snapshot saved.")).toBeVisible();
  const other = await browser.newPage();
  try {
    await live(other, g);
    await click(other, "Connect");
    await other.getByLabel("Private sync key").fill(key);
    await click(other, "Unlock");
    await expect(other.getByText(/Load the current snapshot/)).toBeVisible();
    await click(other, "Load preview");
    await click(other, "Replace local wallet");
    await expect(other.getByText(/Local wallet · 1 card/)).toBeVisible();
    await push(other);
    await expect(other.getByText("Encrypted snapshot saved.")).toBeVisible();
    await push(p);
    await expect(p.getByText(/snapshot changed/)).toBeVisible();
    await click(other, "End preview");
    await click(other, "Confirm end");
    await expect(other.getByText("Free access")).toBeVisible();
    await expect(btn(other, "Save to cloud")).toHaveCount(0);
    await click(other, "Load preview");
    await click(other, "Replace local wallet");
    await click(other, "Delete cloud data");
    await click(other, "Confirm deletion");
    await expect(btn(other, "Unlock")).toBeVisible();
    expect(g.data.rows.size).toEqual(0);
    await click(p, "Lock");
    expect(g.requests.join("")).not.toContain(key);
    expect(g.requests.join("")).not.toContain("Bea Test Canary");
    expect(
      await p.evaluate(() => [localStorage.length, sessionStorage.length]),
    ).toEqual([0, 0]);
  } finally {
    await other.close();
  }
});
test("bank consent, fetch, selected import, direction, classification and disconnect", async ({
  page: p,
}) => {
  const g = gateway();
  await live(p, g);
  await starter(p);
  await click(p, "Bank feed");
  await p.getByLabel("SimpleFIN setup token").fill(fixtureCode);
  await expect(btn(p, "Link SimpleFIN")).toBeDisabled();
  await p.getByLabel("Allow this service").check();
  await click(p, "Link SimpleFIN");
  await click(p, "Fetch transactions");
  await expect(p.getByText("Test provider warning")).toBeVisible();
  await p.getByLabel("Sample Bakery").check();
  await click(p, "Import 1 for review");
  await expect(p.getByText(/review ·/).first()).toBeVisible();
  await expect(p.getByText(/outgoing/)).toBeVisible();
  await expect(p.getByText("$23.45")).toBeVisible();
  await expect(p.getByText("Sample Bakery")).toHaveCount(0);
  await click(p, "Connect");
  await click(p, "Disconnect");
  await click(p, "Confirm disconnect");
  await expect(btn(p, "Link SimpleFIN")).toBeVisible();
  expect([...g.data.rows.values()][0].data.bank).toBeUndefined();
});
test("public demo and merchant lookup keep searches private and handle unavailable sources", async ({
  page: p,
}) => {
  const g = gateway();
  await live(p, g);
  await click(p, "Check a merchant");
  await p.getByLabel("Benefit program").selectOption("dining");
  await p.getByLabel("Property or partner").fill("Five Guys");
  await click(p, "Check live list");
  await expect(p.getByText("Exact listing found")).toBeVisible();
  await p.getByLabel("Property or partner").fill("unknown partner");
  await expect(p.getByText("No listing found")).toBeVisible();
  expect(g.requests.join("")).not.toContain("Five Guys");
  await p.getByLabel("Benefit program").selectOption("hotel");
  await click(p, "Check live list");
  await expect(p.getByText(/provider did not return/)).toBeVisible();
  await click(p, "Bank feed");
  await click(p, "Load bank demo");
  await expect(p.getByText("Demo accounts")).toBeVisible();
  await expect(p.getByText("Sample Bakery")).toBeVisible();
  await expect(p.getByRole("button", { name: /Import .* review/ })).toHaveCount(
    0,
  );
  await click(p, "Clear preview");
  await expect(p.getByText("Sample Bakery")).toHaveCount(0);
});
test("connection navigation works on small screens with accessible controls", async ({
  page: p,
}) => {
  await p.goto(base + "#plans");
  for (let tab of ["Plans", "Merchants", "Bank feed", "Cloud sync"]) {
    await click(p, tab);
    for (let width of [320, 390, 768, 1360]) {
      await p.setViewportSize({ width, height: 820 });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        tab + width,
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
