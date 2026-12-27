import { z } from "zod";
import catalog from "../catalog.json" with { type: "json" };
export const version = "2.0.0";
export const day = z.iso.date();
export const money = z.int().min(0).max(9999999999);
const name = z
  .string()
  .trim()
  .min(1)
  .max(70)
  .refine(
    (v) => !/\d(?:[\s-]*\d){8}|[\x00-\x1f]/.test(v),
    "Use short aliases only",
  );
const key = z.string().regex(/^[\w-]{1,90}$/);
export const periods = [
  "month",
  "quarter",
  "half",
  "year",
  "anniversary",
  "four years",
  "once",
  "stay",
  "custom",
  "statement",
  "rolling",
] as const;
export const kinds = [
  "statement",
  "balance",
  "checkout",
  "certificate",
  "points",
  "access",
  "rate",
  "offer",
  "protection",
  "visit",
] as const;
export const rule = z
  .object({
    id: key,
    product: name,
    title: name,
    cap: money,
    threshold: money.optional(),
    thresholdMode: z.enum(["single", "combined"]).optional(),
    lagAnchor: z.enum(["purchase", "expiry"]).optional(),
    per: money.optional(),
    dec: money.optional(),
    period: z.enum(periods),
    kind: z.enum(kinds),
    note: z.string().max(650),
    days: z.int().min(0).max(730),
    url: z.union([z.literal(""), z.url({ protocol: /^https$/ })]),
    checked: day,
    version: z.int().positive(),
    until: day.optional(),
    start: day.optional(),
    length: z.int().min(1).max(1461).optional(),
    owner: name.optional(),
    pool: key.optional(),
    poolCap: money.optional(),
    active: day.optional(),
    restore: z.boolean().optional(),
    snooze: day.optional(),
  })
  .strict();
export const catalogSchema = z
  .array(rule)
  .max(300)
  .refine((rs) => new Set(rs.map((r) => r.id)).size === rs.length);
export const rules = catalogSchema.parse(catalog);
export const products = [...new Set(rules.map((r) => r.product))];
export const types = [
  "purchase",
  "credit",
  "refund",
  "reversal",
  "fee",
  "fee refund",
  "issued",
  "redeemed",
  "review",
  "ignored",
] as const;
export const entry = z
  .object({
    id: key,
    date: day,
    amount: money,
    account: key,
    holder: name,
    type: z.enum(types),
    rule: key.optional(),
    group: name.optional(),
    baseline: money.optional(),
    eligible: z.boolean().optional(),
    source: z.enum(["manual", "statement"]),
    row: z.int().positive().optional(),
    direction: z.enum(["in", "out"]).optional(),
  })
  .strict();
const account = z
  .object({
    id: key,
    product: name,
    alias: name,
    holders: z.array(name).min(1).max(12),
    anchor: day.optional(),
    from: day.optional(),
    to: day.optional(),
    rules: catalogSchema,
  })
  .strict();
export const scenario = z
  .object({
    id: key,
    tool: z.enum([
      "rebook",
      "refund",
      "missing",
      "folio",
      "bonus",
      "close",
      "household",
      "interest",
      "price",
      "retain",
    ]),
    title: name,
    updated: day,
    state: z.enum(["Open", "Waiting", "Resolved"]),
    values: z
      .record(z.string().regex(/^[a-zA-Z]{1,20}$/), z.string().max(24))
      .refine((v) => Object.keys(v).length <= 30),
    due: day.optional(),
    basis: z.enum(["Example", "Edited", "From wallet"]),
    link: z.array(key).max(100).optional(),
  })
  .strict();
export type Scenario = z.infer<typeof scenario>;
const recovery = z
  .object({
    purchase: key,
    prior: z.array(key).max(20000),
    opened: day,
    initial: money,
    expected: money,
    contacted: day.optional(),
    declined: day.optional(),
    proof: z
      .object({
        date: day,
        credit: key,
        amount: money,
        method: z.enum(["Secure message", "Letter", "Case decision"]),
      })
      .strict()
      .optional(),
  })
  .strict();
export type Recovery = z.infer<typeof recovery>;
export const schema = z
  .object({
    v: z.literal(1),
    asOf: day,
    zone: z
      .string()
      .max(80)
      .refine((x) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: x });
          return true;
        } catch {
          return false;
        }
      }),
    demo: z.boolean(),
    accounts: z.array(account).max(40),
    events: z.array(entry).max(20000),
    recovery: z.array(recovery).max(400).optional(),
    subscriptionPaid: money.optional(),
    scenarios: z.array(scenario).max(100).optional(),
    changes: z.array(z.string().max(120)).max(100),
  })
  .strict()
  .superRefine((w, c) => {
    const fail = () =>
      c.addIssue({
        code: "custom",
        message:
          "Check unique IDs, account, holder, benefit and coverage dates.",
      });
    if (
      new Set(w.recovery?.map((x) => x.purchase)).size !==
        (w.recovery?.length || 0) ||
      new Set(w.scenarios?.map((s) => s.id)).size !==
        (w.scenarios?.length || 0) ||
      new Set(w.accounts.map((a) => a.id)).size !== w.accounts.length ||
      new Set(w.events.map((e) => e.id)).size !== w.events.length
    )
      fail();
    for (const a of w.accounts) {
      if (a.from && a.to && a.from > a.to) fail();
      for (const r of a.rules)
        if (
          (r.url && !rules.some((x) => x.url === r.url)) ||
          (r.start && r.until && r.start > r.until)
        )
          fail();
    }
    for (const e of w.events) {
      const a = w.accounts.find((x) => x.id === e.account);
      if (
        !a ||
        !a.holders.includes(e.holder) ||
        (e.rule &&
          !a.rules.some(
            (r) => r.id === e.rule && (!r.owner || r.owner === e.holder),
          ))
      )
        fail();
      if (
        !["fee", "fee refund", "review", "ignored"].includes(e.type) &&
        !e.rule
      )
        fail();
    }
  });
export type Wallet = z.infer<typeof schema>;
export type Rule = z.infer<typeof rule>;
export type Entry = z.infer<typeof entry>;
export type Account = Wallet["accounts"][number];
export function cents(s: string) {
  const t = s.trim().replace(/^\$/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(t))
    throw Error("Enter dollars with at most two decimal places.");
  const [a, b = ""] = t.replaceAll(",", "").split(".");
  return money.parse(Number(a) * 100 + Number(b.padEnd(2, "0")));
}
export const usd = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 100 ? 2 : 0,
  })
    .format(n / 100)
    .replace("-", "−");
export const localDay = (zone: string) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());
export const blank = (): Wallet => {
  let zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    v: 1,
    demo: false,
    asOf: localDay(zone),
    zone,
    accounts: [],
    events: [],
    changes: [],
  };
};
export const plus = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
const fmt = (y: number, m: number, d = 1) =>
  new Date(
    Date.UTC(y, m - 1, Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate())),
  )
    .toISOString()
    .slice(0, 10);
export function period(r: Rule, date: string, anchor?: string) {
  let [y, m] = date.split("-").map(Number),
    size = (
      { month: 1, quarter: 3, half: 6, year: 12 } as Record<string, number>
    )[r.period];
  if (size) {
    let b = Math.floor((m - 1) / size) * size + 1;
    return { start: fmt(y, b), end: plus(fmt(y, b + size), -1) };
  }
  if (r.period === "anniversary" || r.period === "four years") {
    let src = r.start || (r.period === "anniversary" ? anchor : undefined);
    if (!src) return;
    let [sy, sm, sd] = src.split("-").map(Number),
      step = r.period === "anniversary" ? 1 : 4;
    let base = sy + Math.floor((y - sy) / step) * step;
    if (fmt(base, sm, sd) > date) base -= step;
    return {
      start: fmt(base, sm, sd),
      end: plus(fmt(base + step, sm, sd), -1),
    };
  }
  if (r.period === "rolling" && r.length && r.start) {
    let n = Math.floor(
      (Date.parse(date) - Date.parse(r.start)) / 86400000 / r.length,
    );
    let start = plus(r.start, n * r.length);
    return { start, end: plus(start, r.length - 1) };
  }
  if (r.start && r.until) return { start: r.start, end: r.until };
  if (r.period === "once" && r.until)
    return { start: r.start || "1900-01-01", end: r.until };
}
export const limit = (r: Rule, d: string) =>
  r.cap + (d.slice(5, 7) === "12" ? r.dec || 0 : 0);
export const isCash = (r: Rule) => ["statement", "offer"].includes(r.kind);
export type Case = {
  key: string;
  a: Account;
  r: Rule;
  events: Entry[];
  date: string;
  group: string;
  window?: { start: string; end: string };
  expected: number;
  paid: number;
  net: number;
  posted: number;
  confirmed: number;
  saved?: number;
  baseline?: number;
  check: number;
  status: string;
  due?: string;
  used: number;
  committed: number;
  parts: number[];
  flag: boolean;
};
export const bucket = (a: Account, r: Rule, d: string, g = "") =>
  [
    a.id,
    r.pool || r.id,
    r.owner || "",
    period(r, d, a.anchor)?.start || (r.period === "stay" ? g : "?"),
  ].join(":");
export function audit(w: Wallet) {
  const by = new Map<string, Case>(),
    spent = new Map<string, number>(),
    reserved = new Map<string, number>();
  const events = w.events
    .filter((e) => e.date <= w.asOf)
    .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  let fee = 0,
    review = 0;
  const unresolved = new Map<string, string>();
  for (const e of events) {
    if (e.type === "ignored") continue;
    if (e.type === "review") {
      review++;
      unresolved.set(
        e.account,
        [unresolved.get(e.account) || "", e.date].sort()[1],
      );
      continue;
    }
    if (e.type === "fee" || e.type === "fee refund") {
      fee += e.amount * (e.type === "fee" ? 1 : -1);
      continue;
    }
    let a = w.accounts.find((x) => x.id === e.account)!,
      r = a.rules.find((x) => x.id === e.rule)!;
    let group = e.group || e.id,
      k = JSON.stringify([a.id, r.id, group]);
    if (!by.has(k))
      by.set(k, {
        key: k,
        a,
        r,
        date: e.date,
        events: [],
        group,
        expected: 0,
        paid: 0,
        net: 0,
        posted: 0,
        confirmed: 0,
        check: 0,
        status: "",
        used: 0,
        committed: 0,
        parts: [],
        flag: false,
      });
    by.get(k)!.events.push(e);
  }
  let list = [...by.values()];
  for (let c of list)
    c.date =
      c.events.find((e) => e.type === "purchase" || e.type === "issued")
        ?.date || c.date;
  for (const c of list.sort(
    (a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key),
  )) {
    const { events: es, r, a, date: d, group: g } = c,
      wnd = (c.window = period(r, d, a.anchor));
    const sum = (t: string) =>
      es.reduce((s, e) => s + (e.type === t ? e.amount : 0), 0);
    const buy = es.filter((e) => e.type === "purchase"),
      cost = sum("purchase"),
      refund = sum("refund"),
      back = sum("reversal"),
      credit = sum("credit"),
      issue = sum("issued"),
      redeem = sum("redeemed");
    const actual = credit - back,
      cash = isCash(r),
      l = limit(r, d),
      bk = bucket(a, { ...r, pool: undefined }, d, g),
      pk = bucket(a, r, d, g);
    const left = Math.max(
      0,
      Math.min(
        l - (reserved.get(bk) || 0),
        (r.poolCap ?? Number.MAX_SAFE_INTEGER) - (reserved.get(pk) || 0),
      ),
    );
    let problem =
      (r.kind === "certificate" && !!issue && redeem > issue) ||
      es.some((e) => ["credit", "reversal"].includes(e.type) && !cash) ||
      refund > cost ||
      actual < 0 ||
      (!buy.length && cash) ||
      (!cash && redeem > 0 && redeem > (issue || l)) ||
      es.some((e) => e.type === "credit" && e.date < d);
    const thresholdMet =
      !r.threshold ||
      (r.thresholdMode === "single"
        ? buy.some((e) => e.amount >= r.threshold!) &&
          (refund === 0 || (buy.length === 1 && cost - refund >= r.threshold))
        : cost - refund >= r.threshold);
    const eligible =
      thresholdMet &&
      buy.length > 0 &&
      buy.every(
        (e) =>
          e.eligible &&
          (!r.active || e.date >= r.active) &&
          (!r.until || e.date <= r.until) &&
          (!r.start || e.date >= r.start) &&
          bucket(a, r, e.date, g) === pk,
      );
    let budget = left;
    c.parts = buy.map((e) => {
      let p =
        r.thresholdMode === "single" && e.amount < (r.threshold || 0)
          ? 0
          : Math.min(e.amount, budget, r.per ?? Infinity);
      budget -= p;
      return p;
    });
    const finalCost = cost - refund;
    c.expected =
      cash && eligible && wnd
        ? Math.min(left - budget, Math.max(0, finalCost))
        : 0;
    if (
      cash &&
      (actual > c.expected ||
        back > credit ||
        (refund > 0 && refund < cost) ||
        (back && finalCost > 0))
    )
      problem = true;
    c.net = cash ? actual : 0;
    c.posted = es.reduce(
      (s, e) =>
        s +
        (cash && e.source === "statement"
          ? e.amount *
            (e.type === "credit" ? 1 : e.type === "reversal" ? -1 : 0)
          : 0),
      0,
    );
    c.confirmed = c.net - c.posted;
    c.paid = finalCost - c.net;
    c.used = Math.max(0, cash ? c.net : redeem);
    c.committed = Math.max(
      c.used,
      c.expected,
      !r.restore && cash && refund ? Math.min(left, credit) : 0,
    );
    for (const k of new Set([bk, pk])) {
      spent.set(k, (spent.get(k) || 0) + c.used);
      reserved.set(k, (reserved.get(k) || 0) + c.committed);
    }
    const plans = buy.filter((e) => e.baseline !== undefined);
    if (plans.length > 1) problem = true;
    if (
      !problem &&
      buy.length &&
      plans.length === 1 &&
      ![
        "points",
        "rate",
        "access",
        "visit",
        "certificate",
        "protection",
      ].includes(r.kind)
    ) {
      c.baseline = refund === cost && cost ? 0 : plans[0].baseline;
      c.saved = c.baseline! - c.paid;
    }
    c.flag = problem;
    const gap = Math.max(0, c.expected - c.net);
    const postingStart =
      r.lagAnchor === "expiry" ? r.until : buy.at(-1)?.date || d;
    if (r.days && postingStart) c.due = plus(postingStart, r.days);
    const complete =
      (!unresolved.has(a.id) || unresolved.get(a.id)! < d) &&
      a.from &&
      a.from <= d &&
      a.to &&
      a.to >= w.asOf;
    const expired = (r.until || wnd?.end || "9999") < w.asOf;
    if (problem) c.status = "Review evidence";
    else if (!cash)
      c.status =
        redeem && redeem >= (issue || redeem)
          ? "Redeemed"
          : expired
            ? "Expired"
            : redeem
              ? "Partly redeemed"
              : issue
                ? "Issued"
                : "Recorded";
    else if (cost && cost === refund) c.status = back ? "Reversed" : "Refunded";
    else if (!eligible || !wnd) c.status = "Check eligibility";
    else if (!gap) c.status = c.expected ? "Posted" : "Cap reached";
    else if (plus(r.checked, 90) < w.asOf && r.url)
      c.status = "Check eligibility";
    else if (!c.due) c.status = "Check posting window";
    else if (w.asOf <= c.due)
      c.status = c.net ? "Partially credited" : "Pending";
    else if (!complete) c.status = "Check statement";
    else {
      c.status = "Worth following up";
      c.check = gap;
    }
  }
  const total = (f: (c: Case) => number) => list.reduce((s, c) => s + f(c), 0);
  const saved = total((c) => c.saved ?? 0),
    net = total((c) => c.net);
  const totals = {
    gross: total((c) =>
      isCash(c.r)
        ? c.events.reduce((s, e) => s + (e.type === "credit" ? e.amount : 0), 0)
        : 0,
    ),
    reversed: total((c) =>
      isCash(c.r)
        ? c.events.reduce(
            (s, e) => s + (e.type === "reversal" ? e.amount : 0),
            0,
          )
        : 0,
    ),
    net,
    posted: total((c) => c.posted),
    manual: total((c) => c.confirmed),
    extra: total((c) => (c.saved === undefined ? 0 : c.net - c.saved)),
    saved,
    fee,
    after: saved - fee,
    check: total((c) => c.check),
    review: review + list.filter((c) => c.flag).length,
    unknown: list.filter(
      (c) =>
        c.saved === undefined && c.events.some((e) => e.type === "purchase"),
    ).length,
  };
  return { list, totals, spent, reserved };
}
export function brief(w: Wallet) {
  const { totals, list } = audit(w);
  return {
    version,
    asOf: w.asOf,
    currency: "USD cents",
    totals,
    coverage: w.accounts.map(({ from, to }) => ({ from, to })),
    cases: list.map((c, i) => ({
      number: i + 1,
      title: c.r.url || w.demo ? c.r.title : "Custom benefit",
      date: c.date,
      status: c.status,
      expected: c.expected,
      net: c.net,
      posted: c.posted,
      manual: c.confirmed,
      check: c.check,
      savings: c.saved ?? null,
      checkAfter: c.due,
      source: c.r.url || "User supplied",
      events: c.events.map(({ type, amount, source, date }) => ({
        date,
        type,
        amount,
        source,
      })),
    })),
  };
}
export function packet(c: Case) {
  return [
    "Card Benefits • Private follow-up",
    "Account • [redacted]",
    c.r.url ? c.r.title : "Tracked benefit",
    "Status • " + c.status,
    "Evidence • " +
      (c.a.from || "unknown") +
      " through " +
      (c.a.to || "unknown"),
    ...c.events.map(
      (e) => e.date + "   " + e.type + "   " + usd(e.amount) + "   " + e.source,
    ),
    "Estimated eligible amount " +
      usd(c.expected) +
      "   /   Linked credits " +
      usd(c.net),
    "Window ends " + (c.due || "unknown"),
    c.r.url
      ? c.r.note + " " + c.r.url
      : "Check the original terms and enrollment.",
    c.check
      ? "Hello, I see " +
        usd(c.net) +
        " credited against an estimated " +
        usd(c.expected) +
        " benefit. Could you check whether the remaining " +
        usd(c.check) +
        " qualifies and when I should check again?"
      : "Confirm dates, eligibility, refunds and statement coverage before contacting the issuer.",
  ].join("\n\n");
}
