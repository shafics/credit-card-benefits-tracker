import { test, expect } from "@playwright/test";
import { gateway } from "./host.mjs";
import support from "../work/test.cjs";

const button = (p, name) => p.getByRole("button", { name, exact: true });
const click = (p, name) => button(p, name).click();
test("Merchant evidence stays local until explicit lookup or contribution, supports withdrawal", async ({
  page: p,
}) => {
  const g = gateway(),
    date = "2026-12-27",
    pass = "only for testing 456";
  const r = support.rules.find((r) => r.id === "aplat-0");
  const a = {
    date,
    amount: 1000,
    account: "one",
    holder: "Me",
    rule: r.id,
    group: "item",
    eligible: true,
    source: "statement",
  };
  const w = {
    v: 1,
    asOf: date,
    zone: "America/New_York",
    demo: false,
    accounts: [
      {
        id: "one",
        alias: "Local",
        product: r.product,
        holders: ["Me"],
        from: date,
        to: date,
        rules: [{ ...r, active: date }],
      },
    ],
    events: [
      { ...a, id: "buy", type: "purchase" },
      { ...a, id: "post", type: "credit" },
      { ...a, id: "wait", type: "purchase", group: "waiting" },
    ],
    changes: [],
  };
  const buffer = Buffer.from(await (await support.seal(w, pass)).arrayBuffer());
  await p.clock.setFixedTime(new Date(date + "T17:00:00Z"));
  await p.route("**/skills/cards/api", g.route);
  await p.goto("/skills/cards");
  await click(p, "Privacy");
  await click(p, "Restore backup");
  await p.getByLabel("Backup passphrase", { exact: true }).fill(pass);
  await p.locator("[type=file]").setInputFiles({
    name: "fixture.enc",
    mimeType: "application/octet-stream",
    buffer,
  });
  await click(p, "Replace and restore");
  await click(p, "Connect");
  await click(p, "Start Pro preview");
  await p.getByLabel("I saved this key").check();
  await click(p, "Activate preview");
  await expect(p.getByText("No snapshot yet")).toBeVisible();
  await click(p, "Merchants");
  const panel = p.locator(".outcome-panel");
  const label = (name) => panel.getByLabel(name);
  const live = () =>
    g.requests.map((s) => JSON.parse(s)).filter((x) => x.op === "outcomes");
  await label("Merchant name").fill("Café Synthetic");
  await label("Branch or web store").fill("Osprey Main");
  await label("Payment channel").selectOption("Direct in person");
  expect(live()).toEqual([]);
  const lookup = async () => {
    await click(p, "Look up reported outcomes");
    await expect(panel.getByText(/Insufficient evidence/)).toBeVisible();
    return live().at(-1).cohort;
  };
  const hash = await lookup();
  expect(hash).toMatch(/^[a-f0-9]{64}$/);
  await label("Merchant name").fill("café--SYNTHETIC");
  expect(await lookup()).toBe(hash);
  await label("Payment channel").selectOption("Direct online");
  expect(await lookup()).not.toBe(hash);
  await label("Payment channel").selectOption("Direct in person");
  await label("Branch or web store").fill("Osprey North");
  expect(await lookup()).not.toBe(hash);
  const consent = label("I confirm this is my own");
  const choose = label("Choose your own statement group");
  await choose.selectOption(JSON.stringify(["one", r.id, "waiting"]));
  await expect(consent).toBeDisabled();
  await choose.selectOption(JSON.stringify(["one", r.id, "item"]));
  await expect(button(p, "Contribute this result")).toBeDisabled();
  await consent.check();
  await click(p, "Contribute this result");
  await expect(panel.getByText(/Your report is saved/)).toBeVisible();
  expect(live().at(-1)).toEqual({
    action: "share",
    cohort: expect.any(String),
    op: "outcomes",
    auth: expect.any(String),
    posted: true,
    consent: true,
  });
  await expect(consent).not.toBeChecked();
  await click(p, "Withdraw my reports");
  await click(p, "Confirm withdrawal");
  await expect(panel.getByText(/Reports withdrawn/)).toBeVisible();
  await lookup();
  await expect(panel.getByText(/You have a current report/)).toHaveCount(0);
  expect(g.requests.join("")).not.toMatch(
    /café|synthetic|osprey|Direct in person|2026-12-27/i,
  );
});
