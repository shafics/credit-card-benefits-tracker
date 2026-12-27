import { test, expect } from "@playwright/test";
import fs from "node:fs";
import AxeBuilder from "@axe-core/playwright";
const base = "/skills/cards";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const paste = async (p, s) => {
  await p.getByLabel("Paste selected lines").fill(s);
  await button(p, "Analyze text").click();
};
test("documents · local hotel review, correction, redacted export and calculator", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 850 });
  await p.goto(base + "#documents");
  await p.getByLabel("Document type").selectOption("Hotel bill");
  await p.evaluate(() => document.fonts.ready);
  const urls = [];
  p.on("request", (req) => {
    if (!req.url().startsWith("blob:")) urls.push(req.url());
  });
  await paste(
    p,
    "Property allowance $100.00\n2026-11-01 Restaurant PRIVATE_CANARY $80.00\n2026-11-02 Property credit -$60.00",
  );
  await expect(p.locator(".docgap")).toContainText("$20 to verify");
  await p.getByLabel("Amount for line 3").fill("50.00");
  await expect(p.locator(".docgap")).toContainText("$30 to verify");
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
  const save = p.waitForEvent("download");
  await button(p, "Export summary").click();
  const s = fs.readFileSync(await (await save).path(), "utf8");
  expect(s).not.toContain("PRIVATE_CANARY");
  expect(JSON.parse(s).amountsInCents.hotelGap).toEqual(3000);
  expect(urls).toEqual([]);
  await button(p, "Review hotel bill").click();
  await expect(p.getByLabel(/Eligible room charges/)).toHaveValue("80.00");
});
test("documents · upload CSV, check issuer gap, handle bad PDF and check accessible controls", async ({
  page: p,
}) => {
  await p.goto(base + "#documents");
  await p.getByLabel("Document type").selectOption("Statement");
  const upload = p.getByLabel("Choose a local document");
  await upload.setInputFiles({
    name: "locked.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n/Encrypt"),
  });
  await expect(p.getByRole("alert")).toContainText("unlocked PDF");
  await upload.setInputFiles({
    name: "activity.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Date,Description,Amount\n2026-11-01,Membership,25.00\n2026-11-02,Statement credit,-15.00",
    ),
  });
  await expect(p.locator(".docamount")).toHaveText("$10");
  await p.getByLabel(/Expected issuer credit/).fill("25.00");
  await expect(p.locator(".docgap")).toContainText("$10 to verify");
  const report = await new AxeBuilder({ page: p }).include(".cgdocs").analyze();
  expect(
    report.violations.filter((x) => ["critical", "serious"].includes(x.impact)),
  ).toEqual([]);
  await button(p, "Trace credit").click();
  await expect(p.getByLabel(/Credit seen/)).toHaveValue("15.00");
});
test("documents · receipt imports into review once and protects private source", async ({
  page: p,
}) => {
  await p.goto(base + "#documents");
  const source = "2025-02-14\nBooks PRIVATE_CANARY $31.00\nTotal $31.00";
  await paste(p, source);
  await button(p, "Add a card first").click();
  await p
    .getByLabel("US card product")
    .selectOption("Costco Anywhere Visa by Citi");
  await p.getByLabel("Cardholders sharing").fill("Jo");
  await button(p, "Add to wallet").click();
  await expect(p.getByLabel("Select line 3")).toBeVisible();
  await p.getByLabel("Select line 3").check();
  await p.getByLabel(/I checked dates/).check();
  await button(p, "Add 1 for review").click();
  await expect(p.getByText(/review ·/).first()).toBeVisible();
  await expect(p.locator("body")).not.toContainText("PRIVATE_CANARY");
  await button(p, "Documents").click();
  await paste(p, source);
  await p.getByLabel("Select line 3").check();
  await expect(p.getByText(/Same date and amount/)).toBeVisible();
  await expect(button(p, "Add 1 for review")).toBeDisabled();
});
test("documents · local text PDF hands the receipt total to a price check", async ({
  page: p,
}) => {
  await p.goto(base + "#documents");
  await p.getByLabel("Choose a local document").setInputFiles({
    name: "fictional.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(
      "%PDF-1.4\nstream\nBT (2026-03-01 Books $31.00) Tj ET\nBT (Total $33.50) Tj ET\nendstream\n%%EOF",
    ),
  });
  await expect(p.locator(".docamount")).toHaveText("$33.50");
  await button(p, "Check a price drop").click();
  await expect(p.getByLabel(/Original all-in price/)).toHaveValue("33.50");
  await expect(p.getByLabel(/Comparable price/)).toHaveValue("");
});
