import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
const base = "/skills/cards",
  label = (p, name) => p.getByLabel(name),
  btn = (p, name) => p.getByRole("button", { name, exact: true }),
  click = (p, name) => btn(p, name).click();
const file = async (p, name) => {
  const pending = p.waitForEvent("download");
  await click(p, name);
  return (await pending).path();
};
test("change live quote, edit a case, restore, resolve and undo without any account", async ({
  page: p,
}) => {
  await p.goto(base);
  await expect(p.locator(".verdict")).toContainText("$220 worse");
  await label(p, "New $300 credit").selectOption("Qualifies");
  await expect(p.locator(".verdict")).toContainText("$80 better");
  await click(p, "Check all assumptions");
  await expect(p.locator(".resultpanel")).toContainText("$80 better");
  await label(p, "Case nickname").fill("Autumn stay");
  await click(p, "Save to Cases");
  await expect(p.getByText("Autumn stay")).toBeVisible();
  await click(p, "Open case");
  await label(p, "Cancellation fee ($)").fill("10.75");
  await click(p, "Update case");
  await expect(p.getByText(/\$69.25 better/)).toBeVisible();
  await click(p, "Review in 7 days");
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: /Add reminder/ }).click();
  expect(fs.readFileSync(await (await dl).path(), "utf8")).toContain(
    "BEGIN:VEVENT",
  );
  await click(p, "Save backup");
  await label(p, "Backup passphrase").fill("synthetic-test-key");
  const path = await file(p, "Download encrypted backup");
  await p.reload();
  await click(p, "Open a backup");
  await label(p, "Backup passphrase").fill("synthetic-test-key");
  await p.locator("[type=file]").setInputFiles(path);
  await click(p, "Replace and restore");
  await expect(p.getByText(/\$69.25 better/)).toBeVisible();
  await click(p, "Resolve");
  await expect(btn(p, "Reopen")).toBeVisible();
  await click(p, "Remove");
  await expect(p.getByText("Autumn stay")).toHaveCount(0);
  await click(p, "Undo");
  await expect(btn(p, "Reopen")).toBeVisible();
});
test("snapshot from a purchase requires terms and cannot alter posted totals", async ({
  page: p,
}) => {
  await p.goto(base + "#demo");
  await click(p, "Activity");
  await p.locator(".row").filter({ hasText: "Shared dining" }).last().click();
  await click(p, "Simulate return");
  await expect(label(p, "Net qualifying purchases ($)")).toHaveValue("128");
  await expect(label(p, "Credit received ($)")).toHaveValue("100");
  await expect(btn(p, "Save to Cases")).toBeDisabled();
  await label(p, "Spend threshold ($)").fill("100");
  await label(p, "Proposed return ($)").fill("30");
  await expect(p.locator(".resultpanel")).toContainText("−$70");
  await click(p, "Save to Cases");
  await expect(p.getByText(/Linked group now/)).toContainText("$100 net");
  await click(p, "Today");
  await expect(p.locator(".metrics")).toContainText("−$68");
});
test("all tools and merchant search, safe local downloads and no requests", async ({
  page: p,
}) => {
  await p.goto(base + "#missing");
  await expect(p.locator(".resultpanel")).toContainText("Worth following up");
  await p.evaluate(() => document.fonts.ready);
  const requests = [];
  p.on("request", (r) => {
    if (!r.url().startsWith("blob:")) requests.push(r.url());
  });
  await label(p, "Draft for your review").fill("<script>fictional</script>");
  const str = fs.readFileSync(await file(p, "Export"), "utf8");
  expect(str).toContain("&lt;script&gt;");
  expect(str).not.toContain("<script>");
  expect(fs.readFileSync(await file(p, "Calendar"), "utf8")).toContain(
    "20270401",
  );
  await label(p, "Threshold uses").selectOption("Single charge");
  await expect(p.locator(".resultpanel")).toContainText("Check eligibility");
  await expect(label(p, "Draft for your review")).toHaveCount(0);
  await click(p, "Start blank");
  await expect(label(p, "First qualifying charge")).toHaveValue("");
  await expect(btn(p, "Save to Cases")).toBeDisabled();
  await click(p, "Load example");
  await expect(p.locator(".resultpanel")).toContainText("Worth following up");
  await click(p, "All tools");
  for (const id of [
    "rebook",
    "refund",
    "folio",
    "bonus",
    "close",
    "household",
    "interest",
    "price",
    "retain",
  ]) {
    await label(p, "Choose a tool").selectOption(id);
    await expect(p.locator(".resultpanel h2")).toBeVisible();
  }
  await label(p, "Choose a tool").selectOption("directory");
  await label(p, "Search benefits").fill("Resy");
  await expect(p.getByText(/matching rules/)).not.toHaveText(
    "0 matching rules",
  );
  await label(p, "Purchase channel").selectOption("Third party");
  await expect(p.getByText(/exclusions for delivery/)).toBeVisible();
  await label(p, "Search benefits").fill("fictional-unknown");
  await expect(p.getByText(/Unknown merchant/)).toBeVisible();
  expect(requests).toEqual([]);
});
test("small screens and accessibility for tools, cases and directory", async ({
  page: p,
}) => {
  await p.goto(base + "#rebook");
  for (const view of ["rebook", "missing", "directory", "Cases"]) {
    if (view === "Cases") await click(p, "Cases");
    else await label(p, "Choose a tool").selectOption(view);
    for (const width of [320, 390, 768, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        view + width,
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
