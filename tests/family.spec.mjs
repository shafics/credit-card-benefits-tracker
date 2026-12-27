import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { gateway } from "./host.mjs";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const press = (p, name) => button(p, name).click();
async function start(p, g) {
  await p.route("**/skills/cards/api", g.route);
  await p.goto("/skills/cards#plans");
  await press(p, "Start Pro preview");
  const key = await p.getByLabel("New private sync key").inputValue();
  await p.getByLabel("I saved this key").check();
  await press(p, "Activate preview");
  await expect(p.getByText("No snapshot yet")).toBeVisible();
  await press(p, "Family");
  await press(p, "Open shared planner");
  await expect(button(p, "Create invitation")).toBeVisible();
  return key;
}
async function estimates(p, v) {
  await p.getByLabel("My credit with shared offer").fill("20");
  await p.getByLabel("My best separate credit").fill(v);
  await p.getByLabel("Share these two estimates").check();
  await press(p, "Share my estimates");
  await expect(p.getByText("Your estimates are shared.")).toBeVisible();
}
test("Two adults share a limited plan, reserve one credit, assign review and revoke", async ({
  page: a,
  browser,
}) => {
  const g = gateway();
  const b = await browser.newPage({ viewport: { width: 320, height: 750 } });
  try {
    const key1 = await start(a, g),
      key2 = await start(b, g);
    expect(key1).not.toBe(key2);
    await a.getByLabel("Remaining credit").fill("20");
    await expect(button(a, "Create invitation")).toBeDisabled();
    await a.getByLabel("I agree to share this plan").check();
    await press(a, "Create invitation");
    const code = await a.getByLabel("Single-use invitation").inputValue();
    await b.getByLabel("Invitation code").fill(code);
    await b.getByLabel("I agree to share the offer plan").check();
    await press(b, "Accept invitation");
    await estimates(b, "0");
    await press(a, "Refresh plan");
    await estimates(a, "17");
    await expect(
      a.getByRole("heading", { name: "$37", exact: true }),
    ).toBeVisible();
    await press(a, "Reserve suggested split");
    await expect(
      a.getByRole("heading", { name: "$20 reserved" }),
    ).toBeVisible();
    await press(b, "Refresh plan");
    await expect(button(b, "I used the offer")).toBeVisible();
    expect(
      await b.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await press(b, "I used the offer");
    await press(b, "Switch reviewer");
    await expect(b.getByText("Organizer · Needs review")).toBeVisible();
    await press(a, "Refresh plan");
    await expect(a.getByText("You · Needs review")).toBeVisible();
    await press(a, "Revoke sharing");
    await press(a, "Confirm removal");
    await expect(a.getByText(/Plan removed/)).toBeVisible();
    await press(b, "Refresh plan");
    await expect(button(b, "Accept invitation")).toBeVisible();
    await expect(b.getByText("Statement follow-up")).toHaveCount(0);
    for (const key of [key1, key2])
      expect(g.requests.join("")).not.toContain(key);
    const report = await new AxeBuilder({ page: a })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(report.violations.map((x) => x.id)).toEqual([]);
  } finally {
    await b.close();
  }
});
