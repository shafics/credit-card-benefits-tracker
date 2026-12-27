import { createHmac, timingSafeEqual } from "node:crypto";
import { hash, requireThat, Problem } from "./providers.mjs";

// Test-only Stripe adapter. Production must never enroll a test subscription.
// Existing key-scoped previews remain independent of the checkout provider.
const annual = { Pro: 4900, Family: 7900 };
const cfg = () => {
  const v = process.env;
  const prices = {
    Pro: v.CARDGUARD_PRICE_PRO,
    Family: v.CARDGUARD_PRICE_FAMILY,
  };
  if (
    v.VERCEL_ENV === "production" ||
    v.CARDGUARD_STRIPE_SANDBOX !== "1" ||
    !/^sk_test_[a-zA-Z0-9]+$/.test(v.STRIPE_SECRET_KEY || "") ||
    !/^whsec_[a-zA-Z0-9]+$/.test(v.STRIPE_WEBHOOK_SECRET || "") ||
    !Object.values(prices).every((x) => /^price_[a-zA-Z0-9]+$/.test(x || "")) ||
    prices.Pro === prices.Family
  )
    return null;
  const host = v.VERCEL_URL;
  if (host && !/^[a-zA-Z0-9.-]+\.vercel\.app$/.test(host)) return null;
  return {
    prices,
    key: v.STRIPE_SECRET_KEY,
    secret: v.STRIPE_WEBHOOK_SECRET,
    back:
      (host ? "https://" + host : "http://127.0.0.1:4328") +
      "/skills/cards#plans",
  };
};
export function billingInfo(record, now, base) {
  const enabled = !!cfg(),
    b = record.pay;
  const paid = !!(enabled && b?.state === "active" && b.until > now);
  // Never restart the initial preview after a paid sandbox term has ended.
  const trial = base.tier === "Pro" && !(b?.wasPaid && !base.extended);
  return {
    ...base,
    paid,
    tier: paid || trial ? "Pro" : "Free",
    family: paid
      ? b.plan === "Family"
      : trial && now < record.created + 30 * 86400000,
    expires: paid ? b.until : base.expires,
    billing: {
      enabled,
      status: !enabled
        ? "disabled"
        : b?.state === "active" && !paid
          ? "expired"
          : b?.state || "none",
      portal: enabled && !!b?.customer,
      ...(b?.plan ? { plan: b.plan } : {}),
      ...(b?.until ? { until: b.until } : {}),
      canceling: !!b?.canceling,
      blocked: !!b?.blocked,
    },
  };
}

function configured() {
  const c = cfg();
  requireThat(
    c,
    503,
    "Checkout is unavailable. Free tools and preview access are unchanged.",
  );
  return c;
}
async function stripe(request, c, resource, fields, idempotency) {
  const res = await request("https://api.stripe.com/v1/" + resource, {
    redirect: "error",
    method: fields ? "POST" : "GET",
    signal: AbortSignal.timeout(7000),
    headers: {
      Authorization: "Bearer " + c.key,
      "Stripe-Version": "2024-06-20",
      ...(idempotency ? { "Idempotency-Key": idempotency } : {}),
      ...(fields
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : {}),
    },
    ...(fields ? { body: new URLSearchParams(fields) } : {}),
  });
  if (!res.ok)
    throw new Problem(
      502,
      "Stripe test mode is unavailable. Check your plan status before trying again.",
    );
  const obj = await res.json();
  requireThat(
    obj && obj.livemode !== true,
    502,
    "Expected a Stripe test response.",
  );
  return obj;
}
function validPrice(c, x) {
  const plan = Object.keys(annual).find((k) => x?.id === c.prices[k]);
  if (
    !plan ||
    x.livemode !== false ||
    x.currency !== "usd" ||
    x.unit_amount !== annual[plan] ||
    x.recurring?.interval !== "year" ||
    x.recurring?.interval_count !== 1 ||
    x.recurring?.usage_type !== "licensed"
  )
    return null;
  return plan;
}
function stripeURL(obj, host) {
  const u = new URL(obj.url);
  requireThat(
    u.origin === "https://" + host && !u.username && !u.password,
    502,
    "Invalid provider address.",
  );
  return u.href;
}
// Every webhook is only a trigger. Re-read the provider's current subscription
// rather than ordering state by delivery time or trusting a return URL.
async function reconcile(c, request, record) {
  const b = record.pay;
  const list = await stripe(
    request,
    c,
    "subscriptions?" +
      new URLSearchParams({
        customer: b.customer,
        status: "all",
        limit: "20",
        "expand[]": "data.latest_invoice.charge",
      }),
  );
  requireThat(
    Array.isArray(list.data),
    502,
    "Missing Stripe subscription state.",
  );
  const open = list.data.filter(
    (s) => !["canceled", "incomplete_expired"].includes(s.status),
  );
  requireThat(
    !list.has_more && open.length <= 1,
    409,
    "Review subscriptions in Stripe before continuing.",
  );
  const sub = open[0] || list.data[0];
  if (!sub) {
    record.pay = {
      customer: b.customer,
      events: b.events || [],
      wasPaid: b.wasPaid === true,
      state: "none",
    };
    return;
  }
  requireThat(
    sub.customer === b.customer && sub.livemode === false,
    502,
    "Unexpected subscription owner.",
  );
  const item = sub.items?.data?.[0];
  const plan = validPrice(c, item?.price);
  const until =
    Math.min(
      sub.current_period_end ?? item?.current_period_end ?? 0,
      sub.cancel_at ?? Infinity,
    ) * 1000;
  const inv = sub.latest_invoice;
  const charge = inv?.charge;
  const refunded = !!charge?.refunded;
  const settled =
    inv?.paid === true &&
    inv.status === "paid" &&
    inv.lines?.data?.some(
      (line) => line.price?.id === item?.price?.id && line.amount > 0,
    ) &&
    inv.customer === b.customer &&
    inv.livemode === false &&
    !!charge &&
    charge.customer === b.customer &&
    charge.paid === true &&
    charge.livemode === false &&
    !refunded &&
    !charge.disputed;
  let state = sub.status;
  if (sub.status === "active") {
    if (refunded) state = "refunded";
    else if (charge?.disputed) state = "disputed";
    else if (
      !plan ||
      sub.items.data.length !== 1 ||
      item.quantity !== 1 ||
      !settled ||
      !Number.isSafeInteger(until) ||
      until <= 0
    )
      state = "review";
  }
  record.pay = {
    customer: b.customer,
    events: b.events || [],
    state,
    plan: plan || null,
    blocked: open.length > 0,
    wasPaid:
      b.wasPaid === true || state === "active" || refunded || !!charge?.paid,
    until: Number.isSafeInteger(until) ? until : 0,
    canceling: !!(sub.cancel_at_period_end || sub.cancel_at),
  };
}

export async function billingAction({
  body,
  record,
  path,
  save,
  request,
  now,
}) {
  const c = configured();
  const { op, plan } = body;
  if (op === "billing.refresh") {
    if (record.pay?.customer) await reconcile(c, request, record);
    return { info: await save() };
  }
  requireThat(
    body.consent === true,
    400,
    "Confirm that you want to use Stripe test mode.",
  );
  if (op === "billing.portal") {
    requireThat(record.pay?.customer, 409, "No Stripe test account yet.");
    const link = await stripe(request, c, "billing_portal/sessions", {
      customer: record.pay.customer,
      return_url: c.back,
    });
    return { url: stripeURL(link, "billing.stripe.com") };
  }
  requireThat(
    op === "billing.checkout" &&
      typeof plan === "string" &&
      Object.hasOwn(annual, plan),
    400,
    "Select Pro or Family.",
  );
  const price = await stripe(request, c, "prices/" + c.prices[plan]);
  requireThat(
    validPrice(c, price) === plan && price.active,
    409,
    "This test price does not match the displayed annual rate.",
  );
  const wallet = /^wallets\/([a-f0-9]{64})\.json$/.exec(path)?.[1];
  requireThat(wallet, 409, "No billing reference.");
  const unique = hash(wallet + ":" + record.created);
  if (!record.pay?.customer) {
    const customer = await stripe(
      request,
      c,
      "customers",
      { "metadata[cardguard_ref]": wallet },
      "cg-customer-" + unique,
    );
    requireThat(
      /^cus_[a-zA-Z0-9]+$/.test(customer.id) && customer.livemode === false,
      502,
      "Unavailable test customer.",
    );
    record.pay = { customer: customer.id, state: "none" };
  } else await reconcile(c, request, record);
  if (record.pay.blocked) {
    await save();
    throw new Problem(
      409,
      "A subscription already exists. Refresh your plan or open the Stripe portal.",
    );
  }
  const customer = record.pay.customer;
  const pending = await stripe(
    request,
    c,
    "checkout/sessions?" +
      new URLSearchParams({ customer, status: "open", limit: "1" }),
  );
  if (pending.data.length) {
    const active = pending.data[0];
    requireThat(
      active.customer === customer &&
        active.metadata?.cardguard_plan === plan &&
        active.livemode === false,
      409,
      "An earlier checkout is open. Complete it or wait for it to expire.",
    );
    return {
      info: await save(),
      url: stripeURL(active, "checkout.stripe.com"),
    };
  }
  // Save the customer mapping before checkout so only a matching signed
  // notification or authenticated reconciliation may activate this wallet.
  const info = await save();
  const link = await stripe(
    request,
    c,
    "checkout/sessions",
    {
      customer,
      mode: "subscription",
      "line_items[0][price]": price.id,
      "line_items[0][quantity]": "1",
      "payment_method_types[0]": "card",
      "metadata[cardguard_plan]": plan,
      cancel_url: c.back,
      success_url: c.back,
      expires_at: String(Math.floor(now / 3600000) * 3600 + 7200),
    },
    "cg-checkout-" + unique + "-" + Math.floor(now / 3600000),
  );
  requireThat(
    link.livemode === false && link.customer === customer,
    502,
    "Expected test checkout.",
  );
  return { info, url: stripeURL(link, "checkout.stripe.com") };
}

function parseEvent(raw, sig, secret, now) {
  const parts = String(sig || "")
    .split(",")
    .map((x) => x.trim());
  const timestamp = parts.find((x) => /^t=\d+$/.test(x))?.slice(2);
  requireThat(
    timestamp && Math.abs(now / 1000 - Number(timestamp)) <= 300,
    400,
    "Invalid signature.",
  );
  const digest = createHmac("sha256", secret)
    .update(timestamp + ".")
    .update(raw)
    .digest();
  const ok = parts.some(
    (x) =>
      /^v1=[a-fA-F0-9]{64}$/.test(x) &&
      timingSafeEqual(digest, Buffer.from(x.slice(3), "hex")),
  );
  requireThat(ok, 400, "Invalid signature.");
  let event;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new Problem(400, "Invalid event.");
  }
  requireThat(
    event?.livemode === false && /^evt_[A-Za-z0-9]+$/.test(event.id),
    400,
    "Expected a sandbox event.",
  );
  return event;
}

export async function billingEvent(
  store,
  raw,
  signature,
  request = fetch,
  now = Date.now(),
) {
  const c = configured();
  const event = parseEvent(raw, signature, c.secret, now);
  if (
    !/^(?:customer\.subscription\.(?:created|updated|deleted|paused|resumed)|checkout\.session\.completed|invoice\.(?:paid|payment_failed)|charge\.refunded)$/.test(
      event.type,
    )
  )
    return;
  const customer = event.data?.object?.customer;
  if (typeof customer !== "string" || !/^cus_[A-Za-z0-9]+$/.test(customer))
    return;
  const member = await stripe(request, c, "customers/" + customer);
  const ref = member.metadata?.cardguard_ref;
  if (
    member.id !== customer ||
    member.livemode !== false ||
    !/^[a-f0-9]{64}$/.test(ref || "")
  )
    return;
  const path = "wallets/" + ref + ".json";
  const entry = await store.read(path);
  const record = entry?.data;
  if (
    record?.pay?.customer !== customer ||
    record.pay.events?.includes(event.id)
  )
    return;
  const seen = record.pay.events || [];
  await reconcile(c, request, record);
  record.pay.events = [...seen.slice(-15), event.id];
  // Conflicting conditional writes cause a retry with a fresh provider read.
  await store.write(path, record, entry.etag);
}

export function webhook(store, request = fetch, clock = Date.now) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      requireThat(req.method === "POST", 405, "Use POST.");
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        requireThat(size <= 524288, 413, "Webhook too large.");
        chunks.push(Buffer.from(chunk));
      }
      await billingEvent(
        store,
        Buffer.concat(chunks),
        req.headers["stripe-signature"],
        request,
        clock(),
      );
      res.statusCode = 200;
      res.end("OK");
    } catch (e) {
      res.statusCode =
        e instanceof Problem && [400, 405, 413].includes(e.status)
          ? e.status
          : 503;
      res.end("Event not processed.");
    }
  };
}
