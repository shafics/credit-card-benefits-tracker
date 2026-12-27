import { demo, parseRows, audit } from "../work/test.cjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const samples = JSON.parse(fs.readFileSync("tests/labeled.json", "utf8"));
let accepted = 0,
  wrong = 0,
  missed = 0,
  deferred = 0;
for (const test of samples) {
  const w = demo();
  w.events = w.events.filter(
    (e) => e.group === "Subscription" && e.type === "purchase",
  );
  const a = w.accounts[0];
  const csv = "date,description,amount,type,rule,group,id\n" + test.csv;
  const entry = parseRows(csv, a, w.events, undefined, "positive").out[0];
  w.events.push(entry);
  const result = audit(w);
  const got = result.totals.posted;
  if (got === test.cents && got > 0) accepted++;
  else if (got > 0) wrong++;
  else if (test.cents) missed++;
  else if (entry.type === "review" || result.totals.review > 0) deferred++;
}
const result = {
  cases: samples.length,
  accepted,
  wrong,
  missed,
  deferred,
  precision: accepted / (accepted + wrong),
  recall: accepted / (accepted + missed),
  reviewRate: deferred / samples.filter((s) => s.cents === 0).length,
};
console.log(JSON.stringify(result));
assert.equal(wrong, 0);
assert.ok(result.recall >= 0.9);
assert.equal(result.reviewRate, 1);
const csv =
  "date,description,amount\n" +
  Array.from(
    { length: 10000 },
    (_, i) => "2026-12-02,merchant " + i + ",9.99",
  ).join("\n");
const time = performance.now();
const w = demo();
w.events = parseRows(csv, w.accounts[0], [], undefined, "positive").out;
assert.equal(audit(w).totals.review, 10000);
console.log(
  "10000 rows",
  Math.round(performance.now() - time),
  "ms",
  Math.round(process.memoryUsage().rss / 1048576),
  "MiB RSS",
  process.platform,
  process.arch,
  process.version,
);
