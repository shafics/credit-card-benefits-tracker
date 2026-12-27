import {
  audit,
  period,
  limit,
  bucket,
  type Case,
  type Entry,
  type Wallet,
  type Recovery,
  plus,
  usd,
  localDay,
} from "./engine";
import type { Transaction } from "./network";
export const purchaseId = (c: Case) =>
  c.events.find((e) => e.type === "purchase")?.id;
export function trackRecovery(w: Wallet, c: Case) {
  const purchase = purchaseId(c);
  if (!purchase || !c.check || c.flag)
    throw Error("A supported overdue credit is required.");
  if (w.recovery?.some((r) => r.purchase === purchase)) return w;
  if ((w.recovery?.length || 0) >= 400)
    throw Error("Export and archive an old case first.");
  return {
    ...w,
    recovery: [
      ...(w.recovery || []),
      {
        purchase,
        prior: c.events
          .filter((e) => e.type === "credit" || e.type === "reversal")
          .map((e) => e.id),
        initial: c.net,
        expected: c.expected,
        opened: w.asOf,
      },
    ],
  };
}
export function outcomesFor(w: Wallet, list = audit(w).list) {
  const seen = new Set<string>();
  return (w.recovery || []).map((record) => {
    const c = list.find((c) =>
      c.events.some((e) => e.id === record.purchase && e.type === "purchase"),
    );
    const prior = c && seen.has(c.key);
    if (c) seen.add(c.key);
    const uncertain =
      !c ||
      prior ||
      c.flag ||
      record.expected !== c.expected ||
      record.initial > record.expected ||
      record.opened > w.asOf;
    const received =
      c && !uncertain
        ? Math.max(0, Math.min(c.net, c.expected) - record.initial)
        : 0;
    const proof = record.proof;
    const posts =
      c?.events.filter(
        (e) =>
          e.type === "credit" &&
          !record.prior?.includes(e.id) &&
          e.date >= record.opened &&
          e.source === "statement",
      ) || [];
    const backing = posts.find((e) => proof?.credit === e.id);
    const reversed = c?.events.some(
      (e) =>
        e.type === "reversal" &&
        e.date >= record.opened &&
        !record.prior?.includes(e.id),
    );
    const verified = !!(
      !reversed &&
      !record.declined &&
      proof &&
      record.contacted &&
      backing &&
      record.contacted >= record.opened &&
      record.contacted <= backing.date &&
      proof.date >= backing.date &&
      proof.date <= w.asOf &&
      backing.amount === proof.amount &&
      proof.amount <= received &&
      c &&
      !uncertain
    );
    const recovered = verified ? proof!.amount : 0;
    const gap = c ? Math.max(0, c.expected - c.net) : 0;

    const state = reversed
      ? "Reopened after reversal"
      : uncertain
        ? "Review evidence"
        : !gap
          ? verified
            ? "Documented correction"
            : record.contacted
              ? "Posted after contact"
              : "Posted without contact"
          : record.declined
            ? "Issuer declined"
            : received
              ? "Partially posted"
              : record.contacted
                ? "Awaiting issuer"
                : "Check with issuer";
    return {
      record,
      c,
      reversed,
      uncertain,
      received,
      verified,
      recovered,
      gap,
      posts,
      state,
    };
  });
}
export function recoverySummary(w: Wallet, month = "", list = audit(w).list) {
  const cases = outcomesFor(w, list);
  const recovered = cases.reduce(
    (n, x) =>
      n + (!month || x.record.proof?.date.startsWith(month) ? x.recovered : 0),
    0,
  );
  const posted = list.reduce(
    (n, c) =>
      n +
      c.events.reduce(
        (n, e) =>
          n +
          (e.date.startsWith(month) &&
          e.source === "statement" &&
          ["statement", "offer"].includes(c.r.kind)
            ? e.type === "credit"
              ? e.amount
              : e.type === "reversal"
                ? -e.amount
                : 0
            : 0),
        0,
      ),
    0,
  );
  const fee = w.subscriptionPaid;
  return {
    cases,
    recovered,
    posted,
    fee,
    net: fee === undefined ? undefined : recovered - fee,
    roi: fee ? Math.round((100 * (recovered - fee)) / fee) : undefined,
  };
}
const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function transactionClass(t: Transaction) {
  const d = t.label;
  if (t.direction === "out")
    return /reversal|revoked|clawback/i.test(d)
      ? "Possible reversal"
      : /fee\b/i.test(d)
        ? "Possible fee"
        : "Purchase";
  if (/refund|return|reimburse|cancel|payment|reversal/i.test(d))
    return "Other inflow";
  if (/\b(credit|reward|cashback|rebate)\b/i.test(d)) return "Possible credit";
  return "Review inflow";
}
export function bankMatch(
  w: Wallet,
  t: Transaction,
  account: string,
  list = audit(w).list,
) {
  if (w.events.some((e) => e.id === t.id) || t.date > w.asOf) return undefined;
  const kind = transactionClass(t);
  if (!["Possible reversal", "Possible credit"].includes(kind))
    return undefined;
  const reversal = kind === "Possible reversal";
  const candidates = list.filter(
    (c) =>
      c.a.id === account &&
      c.date <= t.date &&
      !c.flag &&
      (reversal
        ? c.net > 0 && c.net >= t.amount
        : c.expected > c.net && c.expected - c.net === t.amount) &&
      tokens(c.r.title).length >= 4 &&
      (" " + tokens(t.label) + " ").includes(" " + tokens(c.r.title) + " ") &&
      !c.events.some(
        (e) =>
          e.amount === t.amount &&
          e.date === t.date &&
          e.type === (reversal ? "reversal" : "credit"),
      ),
  );
  if (candidates.length !== 1) return;
  return {
    case: candidates[0],
    type: (reversal ? "reversal" : "credit") as "reversal" | "credit",
  };
}
export function applyMatches(
  w: Wallet,
  add: Entry[],
  rows: Transaction[],
  account: string,
  allowed: boolean,
) {
  if (!allowed) return add;
  const list = audit(w).list;
  const matched = add.map((e) => {
    const t = rows.find((t) => t.id === e.id);
    return t && bankMatch(w, t, account, list);
  });
  return add.map((e, i) => {
    const m = matched[i],
      c = m?.case;
    if (
      !c ||
      !m ||
      matched.filter((x) => x?.case.key === c.key).length !== 1 ||
      (c.r.owner && c.r.owner !== e.holder) ||
      c.group.length > 70
    )
      return e;
    return { ...e, group: c.group, rule: c.r.id, type: m.type };
  });
}
export function alerts(w: Wallet, asOf = w.demo ? w.asOf : localDay(w.zone)) {
  const { list, reserved, totals } = audit(w);
  const rows: {
    id: string;
    title: string;
    reason: string;
    when: string;
    page: number;
  }[] = [];
  for (const item of outcomesFor(w, list)) {
    const due =
      item.reversed || item.uncertain
        ? w.asOf
        : item.record.contacted
          ? plus(item.record.contacted, 7)
          : item.record.opened;
    if (
      item.state === "Reopened after reversal" ||
      item.uncertain ||
      (item.gap && !item.record.declined && due <= asOf)
    )
      rows.push({
        id: "case-" + item.record.purchase + "-" + item.state,
        title: item.c?.r.title || "Changed evidence",
        reason: item.state,
        when: due,
        page: 8,
      });
  }
  for (const c of list)
    if (
      c.check &&
      !w.recovery?.some((r) => r.purchase === purchaseId(c)) &&
      (!c.r.snooze || c.r.snooze <= asOf)
    )
      rows.push({
        id: "check-" + c.key,
        title: c.r.title,
        reason: usd(c.check) + " to verify",
        when: c.due ? plus(c.due, 1) : w.asOf,
        page: 8,
      });
  for (const a of w.accounts)
    if (a.to && a.to < asOf && a.rules.some((r) => r.active))
      rows.push({
        id: "cover-" + a.id,
        title: a.alias,
        reason: "Review newer statements",
        when: plus(a.to, 1),
        page: 1,
      });
  if (totals.review)
    rows.push({
      id: "review-" + totals.review,
      title: "Activity",
      reason: totals.review + " to classify",
      when: w.asOf,
      page: 2,
    });
  const pools = new Set<string>();
  for (const a of w.accounts)
    for (const r of a.rules) {
      if (
        !r.active ||
        (r.snooze && r.snooze > asOf) ||
        (r.start && r.start > asOf) ||
        r.kind === "certificate"
      )
        continue;
      const end = period(r, asOf, a.anchor)?.end;
      const due = r.until && (!end || r.until < end) ? r.until : end;
      const key = bucket(a, r, asOf);
      if (
        !due ||
        due < asOf ||
        due > plus(asOf, 7) ||
        pools.has(key) ||
        limit(r, asOf) <= (reserved.get(key) || 0)
      )
        continue;
      pools.add(key);
      rows.push({
        id: "reset-" + key,
        title: r.title,
        reason: "Check unused benefit before reset or expiry",
        when: due,
        page: 1,
      });
    }
  for (const s of w.scenarios || [])
    if (s.due && s.state !== "Resolved" && s.due <= plus(asOf, 7))
      rows.push({
        id: "saved-" + s.id,
        title: s.title,
        reason: "Saved decision due",
        when: s.due,
        page: 6,
      });
  return rows.sort((a, b) => a.when.localeCompare(b.when));
}
