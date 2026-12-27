import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import {
  audit,
  demo,
  period,
  plus,
  schema,
  cents,
  usd,
  packet,
  parseRows,
  match,
  html,
  ics,
  limit,
  rules,
  products,
  seal,
  openVault,
} from "../work/test.cjs";
const csv = fs.readFileSync("examples/activity.csv", "utf8");
const run = (...args) =>
  JSON.parse(execFileSync(process.execPath, ["dist/cli/cards.cjs", ...args]));
const stream = (w) => audit(w).list.find((c) => c.r.id === "stream");
test("all reported totals in cents", () => {
  assert.deepEqual(audit(demo()).totals, {
    gross: 31500,
    reversed: 20000,
    net: 11500,
    posted: 11500,
    manual: 0,
    extra: 8800,
    saved: 2700,
    fee: 9500,
    after: -6800,
    check: 1000,
    review: 0,
    unknown: 0,
  });
});
test("CLI flag paths including spaces and reports", () => {
  const file = "work/private sample.csv";
  fs.writeFileSync(file, csv);
  assert.deepEqual(
    run("demo"),
    run("audit", "--wallet", "examples/household.json", "--csv", file),
  );
  assert.ok(
    execFileSync(process.execPath, [
      "dist/cli/cards.cjs",
      "report",
      "--wallet",
      "examples/household.json",
      "--csv",
      file,
    ])
      .toString()
      .includes("remaining $10"),
  );
});
test("idempotent overlap and repeated legitimate charges", () => {
  const w = demo(),
    a = w.accounts[0];
  assert.equal(parseRows(csv, a, w.events).duplicates, 10);
  const repeat =
    "date,amount,description\n" +
    '2026-12-04,"1,203.15","Coffee, Main"\n'.repeat(2);
  const l = parseRows(repeat, a, [], undefined, "negative");
  assert.equal(l.out.length, 2);
  assert.equal(l.out[0].amount, 120315);
  assert.equal(
    parseRows(repeat, a, l.out, undefined, "negative").duplicates,
    2,
  );
});
test("date, dollar and CSV boundaries", () => {
  assert.equal(cents("1,200.06"), 120006);
  assert.equal(usd(-6825), "−$68.25");
  assert.equal(usd(1200), "$12");
  for (let v of ["2.003", "1e6", "2,3", "-5", "NaN"])
    assert.throws(() => cents(v));
  for (let v of [
    "date,date,amount\n2026-01-01,x,1",
    "date,amount\n2026-02-30,1",
    "date,amount,currency\n2026-03-02,2,EUR",
    "date,amount\n1/2/2026,1",
    'date,amount\n2026-01-02,"2',
    "date,amount\n2026-02-02,one",
  ])
    assert.throws(() =>
      parseRows(v, demo().accounts[0], [], undefined, "negative"),
    );
  assert.equal(
    parseRows(
      "\ufeffDate,Credit,Debit\r\n12/13/2026,(34.12),",
      demo().accounts[0],
      [],
      undefined,
      "typed",
      "us",
    ).out[0].amount,
    3412,
  );
});
test("split payer and independent account", () => {
  let w = demo(),
    d = audit(w).list[1];
  assert.deepEqual(d.parts, [7000, 3000]);
  w.accounts.push({ ...w.accounts[0], id: "second" });
  w.events.find((e) => e.group === "Dinner" && e.holder === "Sam").account =
    "second";
  const both = audit(w).list.filter((c) => c.group === "Dinner");
  assert.equal(
    both.reduce((a, c) => a + c.expected, 0),
    12800,
  );
  assert.equal(
    both.reduce((a, c) => a + c.net, 0),
    10000,
  );
  assert.equal(both[1].net, 0);
});
test("net credits survive order, clawbacks and case resolution", () => {
  const w = demo();
  w.events.reverse();
  assert.equal(audit(w).totals.net, 11500);
  assert.equal(audit(w).list[0].status, "Reversed");
  w.events.push({
    ...w.events.find((e) => e.rule === "stream" && e.type === "credit"),
    date: "2026-12-20",
    amount: 1000,
    id: "other",
  });
  assert.equal(audit(w).totals.after, -5800);
  assert.equal(stream(w).check, 0);
});
test("unconfirmed coverage and unresolved refunds suppress claims", () => {
  const w = demo();
  w.accounts[0].to = "2026-12-05";
  assert.equal(stream(w).status, "Check statement");
  assert.equal(stream(w).check, 0);
  w.events = w.events.filter((e) => e.type !== "reversal");
  assert.equal(audit(w).list[0].flag, true);
  assert.equal(audit(w).list[0].saved, undefined);
});
test("time boundaries, unknown windows and eligibility", () => {
  const w = demo();
  w.asOf = "2026-12-15";
  assert.equal(stream(w).status, "Partially credited");
  w.asOf = "2026-12-16";
  assert.equal(stream(w).check, 1000);
  w.accounts[0].rules[1].days = 0;
  assert.equal(stream(w).check, 0);
  w.accounts[0].rules[1].active = "2026-12-05";
  assert.equal(stream(w).expected, 0);
});
test("expense baselines are counted once, can be negative or unknown", () => {
  let w = demo();
  let d = w.events.find((e) => e.baseline === 4000);
  d.baseline = 2000;
  assert.equal(audit(w).totals.after, -8800);
  delete d.baseline;
  assert.equal(audit(w).totals.unknown, 1);
  d.baseline = 0;
  assert.equal(audit(w).list[1].saved, -2800);
});
test("noncash checkout and certificate events do not initiate claims", () => {
  const w = demo();
  w.accounts[0].rules[1].kind = "checkout";
  w.events = w.events.filter(
    (e) => e.rule !== "stream" || e.type === "purchase",
  );
  assert.equal(stream(w).check, 0);
  assert.equal(stream(w).expected, 0);
  const e = w.events.at(-1);
  e.type = "issued";
  w.accounts[0].rules[1].kind = "certificate";
  w.events.push({ ...e, type: "redeemed", id: "redeem" });
  assert.equal(stream(w).status, "Redeemed");
  assert.equal(stream(w).net, 0);
  assert.equal(stream(w).saved, undefined);
});
test("new period and historical post", () => {
  let w = demo();
  w.events.at(-1).date = "2027-01-03";
  w.asOf = "2027-01-04";
  assert.equal(stream(w).window.end, "2026-12-31");
  assert.equal(stream(w).net, 1500);
  assert.equal(
    limit(
      rules.find((r) => r.dec),
      "2026-12-01",
    ),
    3500,
  );
  assert.equal(period({ period: "month" }, "2024-02-03").end, "2024-02-29");
  assert.equal(period({ period: "half" }, "2026-07-01").start, "2026-07-01");
  assert.equal(
    period({ period: "anniversary" }, "2025-03-01", "2024-02-29").start,
    "2025-02-28",
  );
  assert.equal(
    period({ period: "rolling", start: "2026-01-01", length: 30 }, "2026-01-31")
      .end,
    "2026-03-01",
  );
  assert.equal(plus("2026-03-08", 1), "2026-03-09");
});
test("random purchases never allocate beyond the pool or purchase", () => {
  for (let i = 1; i <= 100; i++) {
    let w = demo();
    w.accounts[0].rules[0].pool = "house";
    w.accounts[0].rules[0].poolCap = i * 50;
    const c = audit(w).list[1];
    assert.ok(c.expected <= i * 50);
    assert.ok(c.parts.every((a, n) => a >= 0 && a <= c.events[n].amount));
  }
});
test("generic credits and ties stay unconfirmed", () => {
  const w = demo(),
    a = w.accounts[0];
  let args = [a, "Streaming statement credit", "2026-12-03", 1500, true];
  assert.equal(match(...args, w.events).group, "Subscription");
  assert.equal(match(...args, [...w.events, ...w.events]), undefined);
  assert.equal(
    match(a, "merchant refund", ...args.slice(2), w.events),
    undefined,
  );
});
test("escape hostile strings, validate backups and exclude aliases", async () => {
  let w = demo();
  let c = stream(w);
  assert.ok(!packet(c).includes("Alex"));
  c.r.note = "<script>bad</script>";
  c.r.url = "https://example.org/";
  assert.ok(!html(c).includes("<script>"));
  assert.ok(!ics("uid", "2026-12-26", "x\nATTACK").includes("\nATTACK"));
  assert.throws(() => schema.parse(w));
  let box = await seal(demo(), "only a test key");
  assert.equal(
    audit(await openVault(box, "only a test key")).totals.after,
    -6800,
  );
  await assert.rejects(openVault(box, "wrong test key"));
  await assert.rejects(openVault(box.slice(0, -1), "only a test key"));
});
test("catalog has issuer links and no duplicate rules", () => {
  assert.equal(products.length, 8);
  assert.equal(rules.length, 35);
  assert.equal(new Set(rules.map((x) => x.product + x.title)).size, 35);
  assert.ok(rules.every((r) => r.url.startsWith("https://")));
});
