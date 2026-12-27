import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { Readable } from "node:stream";
import {
  billingAction,
  billingInfo,
  billingEvent,
  webhook,
} from "../server/billing.mjs";
import { fakeStore } from "./host.mjs";
import { hash } from "../server/providers.mjs";

const wallet = hash("fictional-wallet"),
  path = "wallets/" + wallet + ".json",
  now = Date.UTC(2026, 11, 27),
  expires = now + 365 * 86400000,
  member = {
    id: "cus_Test",
    livemode: false,
    metadata: { cardguard_ref: wallet },
  };
const key = ["sk", "test", "fictional"].join("_");
Object.assign(process.env, {
  CARDGUARD_STRIPE_SANDBOX: "1",
  STRIPE_SECRET_KEY: key,
  STRIPE_WEBHOOK_SECRET: "whsec_example",
  CARDGUARD_PRICE_PRO: "price_49",
  CARDGUARD_PRICE_FAMILY: "price_79",
  VERCEL_ENV: "preview",
  VERCEL_URL: "cardguard-testing.vercel.app",
});
const base = { tier: "Free", expires: now - 1 };
const info = (r, t = now) => billingInfo(r, t, base);
const fresh = () => ({
  created: now - 86400000 * 31,
  blob: "synthetic-opaque-wallet-data",
});
const price = (plan = "Pro") => ({
  id: plan === "Pro" ? "price_49" : "price_79",
  active: true,
  livemode: false,
  unit_amount: plan === "Pro" ? 4900 : 7900,
  currency: "usd",
  recurring: { interval: "year", interval_count: 1, usage_type: "licensed" },
});
const subscription = (plan = "Pro") => ({
  customer: member.id,
  livemode: false,
  current_period_end: expires / 1000,
  status: "active",
  items: { data: [{ price: price(plan), quantity: 1 }] },
  latest_invoice: {
    paid: true,
    status: "paid",
    lines: { data: [{ price: price(plan), amount: price(plan).unit_amount }] },
    customer: member.id,
    livemode: false,
    charge: {
      customer: member.id,
      livemode: false,
      paid: true,
      refunded: false,
    },
  },
});
const event = (id = "A", type = "invoice.paid", live = false, when = now) => {
  const raw = Buffer.from(
    JSON.stringify({
      id: "evt_" + id,
      livemode: live,
      type,
      data: { object: { customer: member.id } },
    }),
  );
  const stamp = when / 1000;
  const signature =
    "t=" +
    stamp +
    ",v1=" +
    createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(stamp + ".")
      .update(raw)
      .digest("hex");
  return { raw, signature };
};
async function setup() {
  const store = fakeStore();
  await store.write(path, fresh(), null);
  const context = {
    store,
    calls: [],
    subscriptions: [],
    sessions: [],
    activePrice: price(),
  };
  context.request = async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, "https://api.stripe.com");
    assert.equal(options.headers.Authorization, "Bearer " + key);
    assert.equal(options.redirect, "error");
    assert(
      !JSON.stringify([u, options.body?.toString()]).includes(
        "synthetic-opaque-wallet-data",
      ),
    );
    const p = u.pathname;
    context.calls.push(p);
    if (p.includes("/prices/")) return Response.json(context.activePrice);
    if (p === "/v1/customers") {
      assert.equal(options.body.get("metadata[cardguard_ref]"), wallet);
      assert(options.headers["Idempotency-Key"]);
      return Response.json(member);
    }
    if (p === "/v1/customers/cus_Test") return Response.json(member);
    if (p === "/v1/subscriptions") {
      assert.equal(u.searchParams.get("customer"), member.id);
      return Response.json({ data: context.subscriptions });
    }
    if (p === "/v1/checkout/sessions") {
      if (options.method === "GET")
        return Response.json({ data: context.sessions });
      assert.equal(options.body.get("customer"), member.id);
      assert.equal(
        options.body.get("line_items[0][price]"),
        context.activePrice.id,
      );
      assert.equal(
        options.body.get("success_url"),
        "https://cardguard-testing.vercel.app/skills/cards#plans",
      );
      assert(options.headers["Idempotency-Key"]);
      const session = {
        livemode: false,
        customer: member.id,
        url: "https://checkout.stripe.com/testfake",
        metadata: {
          cardguard_plan: options.body.get("metadata[cardguard_plan]"),
        },
      };
      context.sessions.push(session);
      return Response.json(session);
    }
    if (p === "/v1/billing_portal/sessions") {
      assert.equal(options.body.get("customer"), member.id);
      return Response.json({ url: "https://billing.stripe.com/fictional" });
    }
    throw Error("Unexpected provider operation");
  };
  context.action = async (body) => {
    const { data, etag } = await store.read(path);
    return billingAction({
      body,
      record: data,
      path,
      request: context.request,
      now,
      save: async () => {
        await store.write(path, data, etag);
        return info(data);
      },
    });
  };
  context.state = async (t = now) => info((await store.read(path)).data, t);
  context.notify = async ({ raw, signature }) =>
    billingEvent(store, raw, signature, context.request, now);
  return context;
}
const checkout = { op: "billing.checkout", plan: "Pro", consent: true };
test("billing is opt-in and refuses production, incomplete setup, live keys and mismatched prices", async () => {
  const x = await setup();
  for (const [k, v] of [
    ["VERCEL_ENV", "production"],
    ["CARDGUARD_STRIPE_SANDBOX", "0"],
    ["STRIPE_WEBHOOK_SECRET", ""],
    ["STRIPE_SECRET_KEY", ["sk", "live", "invalid"].join("_")],
  ]) {
    const restore = process.env[k];
    process.env[k] = v;
    try {
      assert.equal((await x.state()).billing.enabled, false);
      await assert.rejects(x.action(checkout), /unavailable/);
    } finally {
      process.env[k] = restore;
    }
  }
  await assert.rejects(x.action({ ...checkout, consent: false }), /Confirm/);
  await assert.rejects(x.action({ ...checkout, plan: "Enterprise" }), /Select/);
  assert.equal(x.calls.length, 0);
  x.activePrice = price("Family");
  await assert.rejects(x.action(checkout), /annual rate/);
  x.activePrice = { ...price(), unit_amount: 1 };
  await assert.rejects(x.action(checkout), /annual rate/);
});
test("checkout retry cannot grant membership, create a second session, override the plan or open another customer", async () => {
  const x = await setup();
  const a = await x.action({
    ...checkout,
    tier: "Family",
    price: "price_79",
    customer: "cus_Other",
  });
  assert.equal(a.info.tier, "Free");
  assert.equal((await x.action(checkout)).url, a.url);
  x.activePrice = price("Family");
  await assert.rejects(
    x.action({ ...checkout, plan: "Family" }),
    /earlier checkout/,
  );
  assert.equal(x.sessions.length, 1);
  assert.equal(x.calls.filter((p) => p === "/v1/customers").length, 1);
  assert.match(
    (await x.action({ op: "billing.portal", consent: true })).url,
    /billing.stripe.com/,
  );
});
test("signed event, retry, out-of-order changes, Family upgrade, downgrade and end-of-term cancellation", async () => {
  const x = await setup();
  await x.action(checkout);
  x.subscriptions = [subscription()];
  await x.notify(event());
  const first = await x.store.read(path);
  assert.equal(info(first.data).tier, "Pro");
  assert.equal(info(first.data).family, false);
  await x.notify(event());
  assert.equal((await x.store.read(path)).etag, first.etag);
  await assert.rejects(x.action(checkout), /already exists/);
  x.subscriptions = [subscription("Family")];
  await x.notify(event("B", "customer.subscription.updated"));
  assert.equal((await x.state()).family, true);
  await x.notify(event("old", "customer.subscription.deleted"));
  assert.equal((await x.state()).family, true);
  x.subscriptions = [{ ...subscription(), cancel_at_period_end: true }];
  const { info: s } = await x.action({ op: "billing.refresh" });
  assert.equal(s.family, false);
  assert.equal(s.billing.canceling, true);
  assert.equal((await x.state(expires - 1)).paid, true);
  assert.equal((await x.state(expires)).tier, "Free");
  x.subscriptions[0].status = "canceled";
  await x.notify(event("C", "customer.subscription.deleted"));
  assert.equal((await x.state()).tier, "Free");
  assert.equal((await x.store.read(path)).data.blob, fresh().blob);
});
test("an incomplete invoice, failure, recovery and full refund are checked with current provider state", async () => {
  const x = await setup();
  await x.action(checkout);
  const sub = subscription();
  x.subscriptions = [sub];
  sub.latest_invoice.paid = false;
  await x.notify(event());
  assert.equal((await x.state()).paid, false);
  sub.latest_invoice.paid = true;
  sub.status = "past_due";
  await x.notify(event("B", "invoice.payment_failed"));
  assert.equal((await x.state()).tier, "Free");
  sub.status = "active";
  await x.notify(event("C", "invoice.paid"));
  assert.equal((await x.state()).paid, true);
  sub.latest_invoice.charge.refunded = true;
  await x.notify(event("D", "charge.refunded"));
  assert.equal((await x.state()).tier, "Free");
  assert.equal((await x.state()).billing.status, "refunded");
  const data = (await x.store.read(path)).data;
  assert.equal(
    billingInfo(data, now, { tier: "Pro", expires: now + 60000 }).tier,
    "Free",
  );
});
test("webhook reads unmodified bytes, rejects stale and invalid signatures, ignores unrelated accounts", async () => {
  const x = await setup();
  await x.notify(event());
  assert.equal((await x.state()).tier, "Free");
  await x.action(checkout);
  x.subscriptions = [subscription("Family")];
  const receive = async ({ raw, signature }) => {
    const req = Readable.from([raw.subarray(0, 6), raw.subarray(6)]);
    req.headers = { "stripe-signature": signature };
    req.method = "POST";
    const res = { setHeader() {}, end() {} };
    await webhook(x.store, x.request, () => now)(req, res);
    return res.statusCode;
  };
  assert.equal(await receive(event("live", "invoice.paid", true)), 400);
  assert.equal(
    await receive(event("old", "invoice.paid", false, now - 301000)),
    400,
  );
  assert.equal(
    await receive({
      ...event(),
      raw: Buffer.concat([event().raw, Buffer.from(" ")]),
    }),
    400,
  );
  assert.equal((await x.state()).paid, false);
  assert.equal(await receive(event()), 200);
  assert.equal((await x.state()).family, true);
});
test("a Pro invoice cannot grant an unbilled Family upgrade", async () => {
  const x = await setup();
  await x.action(checkout);
  const next = subscription("Family");
  next.latest_invoice = subscription("Pro").latest_invoice;
  x.subscriptions = [next];
  await x.notify(event("upgrade", "customer.subscription.updated"));
  const state = await x.state();
  assert.equal(state.family, false);
  assert.equal(state.billing.status, "review");
});
