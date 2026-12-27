import { test, expect } from "@playwright/test";
import { fakeStore } from "./host.mjs";
import { service } from "../server/service.mjs";

test("annual plan prices remain visible without enabling public checkout", async ({
  page: p,
}) => {
  await p.goto("/skills/cards#plans");
  const area = p.getByRole("region", { name: "Annual plan comparison" });
  await expect(area).toContainText("Pro · $49/year");
  await expect(area).toContainText("Family · $79/year");
  await expect(area).toContainText("unavailable");
  await expect(area.getByRole("button", { name: /checkout/i })).toHaveCount(0);
});

test("Stripe test checkout and portal through the service with a simulated provider", async ({
  page: p,
}) => {
  const settings = {
    CARDGUARD_STRIPE_SANDBOX: "1",
    STRIPE_SECRET_KEY: ["sk", "test", "fictional"].join("_"),
    STRIPE_WEBHOOK_SECRET: "whsec_example",
    CARDGUARD_PRICE_PRO: "price_49",
    CARDGUARD_PRICE_FAMILY: "price_79",
    VERCEL_ENV: "preview",
    VERCEL_URL: "cardguard-sandbox.vercel.app",
  };
  const restore = Object.fromEntries(
    Object.keys(settings).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, settings);
  try {
    let invoice;
    const price = {
      id: "price_79",
      active: true,
      livemode: false,
      currency: "usd",
      unit_amount: 7900,
      recurring: {
        interval_count: 1,
        interval: "year",
        usage_type: "licensed",
      },
    };
    const customer = "cus_Private";
    const mode = { customer, livemode: false };
    const run = service(fakeStore(), async (url, opt) => {
      const route = new URL(url).pathname;
      if (route === "/v1/customers")
        return Response.json({ id: customer, livemode: false });
      if (route === "/v1/prices/price_79") return Response.json(price);
      if (route === "/v1/checkout/sessions")
        return Response.json(
          opt.method === "GET"
            ? { data: [] }
            : { ...mode, url: "https://checkout.stripe.com/fake" },
        );
      if (route === "/v1/billing_portal/sessions")
        return Response.json({
          ...mode,
          url: "https://billing.stripe.com/fake",
        });
      if (route === "/v1/subscriptions")
        return Response.json({ data: invoice ? [invoice] : [] });
      throw Error("Unexpected provider endpoint");
    });
    await p.route("**/skills/cards/api", async (r) => {
      const body = r.request().postDataJSON();
      await r.fulfill({ json: await run(body) });
    });
    await p.goto("/skills/cards#plans");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await click("Start Pro preview");
    await p.getByLabel("I saved this key").check();
    await click("Activate preview");
    await expect(p.getByText("No snapshot yet")).toBeVisible();
    await click("Plans");
    const block = p.getByRole("region", { name: "Annual plan comparison" });
    await expect(
      block.getByRole("button", { name: "Test Family checkout" }),
    ).toBeDisabled();
    await block.getByRole("checkbox").check();
    await click("Test Family checkout");
    await expect(block.getByRole("link")).toHaveAttribute(
      "href",
      "https://checkout.stripe.com/fake",
    );
    await expect(block).toContainText("Test subscription · none");
    invoice = {
      ...mode,
      items: { data: [{ price, quantity: 1 }] },
      current_period_end: Math.floor(Date.now() / 1000) + 86400,
      status: "active",
      latest_invoice: {
        ...mode,
        paid: true,
        status: "paid",
        lines: { data: [{ price: price, amount: price.unit_amount }] },
        charge: { ...mode, paid: true },
      },
    };
    await click("Refresh billing status");
    await expect(block).toContainText("Family test subscription · active");
    await click("Manage test subscription");
    await expect(block.getByRole("link")).toHaveAttribute(
      "href",
      "https://billing.stripe.com/fake",
    );
    invoice.status = "canceled";
    await click("Refresh billing status");
    await expect(block).toContainText("Test subscription · canceled");
    await click("Cloud sync");
    await expect(p.getByText("Free access", { exact: true })).toBeVisible();
  } finally {
    for (const [k, v] of Object.entries(restore))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  }
});
