import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  assign,
  calculate,
  defaults,
  tools,
  openVault,
  demo,
  audit,
  schema,
} from "../work/test.cjs";
function solve(id, patch = {}) {
  let t = tools.find((t) => t.id === id),
    result = calculate(t, { ...defaults(t), ...patch });
  return { ...result, ...Object.fromEntries(result.lines) };
}
test("v1 encrypted fictional wallet still opens and keeps exact ledger", async () => {
  const file = new Blob([
    Buffer.from(readFileSync("tests/legacy.b64", "utf8"), "base64"),
  ]);
  const w = await openVault(file, "demo fixture password");
  assert.deepEqual(w, JSON.parse(JSON.stringify(demo())));
  assert.equal(audit(w).totals.after, -6800);
});
test("rebooking, retained credit, uncertain eligibility, fees and unequal terms", () => {
  assert.equal(solve("rebook").headline, "$220 worse");
  assert.equal(
    solve("rebook", { eligible: "Qualifies" }).headline,
    "$80 better",
  );
  assert.equal(
    solve("rebook", { eligible: "Unknown" })["Effect of switching"],
    "$220 worse to $80 better",
  );
  assert.equal(
    solve("rebook", { loss: "Kept", fee: "80" }).headline,
    "Same cost",
  );
  assert.equal(solve("rebook", { same: "No" }).headline, "Check comparability");
  assert.throws(() => solve("rebook", { quote: "200", eligible: "Qualifies" }));
});
test("return only crosses below minimum, preserves cents and keeps separate bonus risk", () => {
  assert.equal(solve("refund")["If all at-risk credits reverse"], "−$15");
  assert.equal(
    solve("refund", { refund: "20" }).headline,
    "Threshold preserved",
  );
  assert.equal(
    solve("refund", { refund: "20.01" }).headline,
    "Threshold crossed",
  );
  assert.equal(
    solve("refund", { bonusMin: "300", bonus: "100" })[
      "If all at-risk credits reverse"
    ],
    "−$115",
  );
  assert.equal(
    solve("refund", { min: "330" }).headline,
    "Already below threshold",
  );
  assert.throws(() => solve("refund", { refund: "321" }));
});
test("threshold, payment matching, incomplete coverage and inclusive window", () => {
  assert.equal(solve("missing").headline, "Worth following up");
  assert.equal(solve("missing")["Worth checking now"], "$10");
  assert.equal(solve("missing").deadline, "2027-04-01");
  for (const [patch, status] of [
    [{ kind: "Single charge" }, "Check eligibility"],
    [{ coverage: "Unknown" }, "Check statement"],
    [{ link: "No" }, "Match needs review"],
    [{ today: "2027-03-31" }, "Still within window"],
    [{ verified: "No" }, "Check eligibility"],
    [{ paid: "60" }, "Fully posted"],
  ]) {
    let r = solve("missing", patch);
    assert.equal(r.headline, status);
    assert.equal(r.draft, undefined);
  }
});
test("custom rule separates minimums and offer expiration from purchase date", () => {
  const w = demo(),
    d = w.accounts[0].rules[0];
  w.events = w.events.filter(
    (e) => e.rule === "dining" && e.type === "purchase",
  );
  const row = () => audit(schema.parse(w)).list[0];
  Object.assign(d, {
    until: "2026-11-30",
    lagAnchor: "expiry",
    days: 26,
    threshold: 11000,
    thresholdMode: "combined",
  });
  assert.equal(row().due, "2026-12-26");
  assert.equal(row().status, "Pending");
  d.days = 25;
  assert.equal(row().check, 10000);
  d.thresholdMode = "single";
  assert.equal(row().expected, 0);
  assert.equal(row().status, "Check eligibility");
  d.threshold = 7000;
  assert.equal(row().expected, 7000);
  delete d.until;
  assert.equal(row().status, "Check posting window");
});
test("hotel separates unused allowance and omitted bill credits", () => {
  let r = solve("folio", { eligible: "90", meal: "70" });
  assert.equal(r["Property allowance unused"], "$10");
  assert.equal(r["Property credit gap"], "$30");
  assert.equal(r["Separate breakfast gap"], "$10");
  assert.equal(r.headline, "$40 to verify");
  assert.equal(r["Guests beyond breakfast coverage"], "1");
});
test("bonus progress excludes fees, pending and refunds", () => {
  const r = solve("bonus");
  assert.equal(r.headline, "$115 short");
  assert.equal(r["Posted qualifying spend"], "$3,885");
  assert.equal(r["If pending spend posts"], "$0");
  assert.match(solve("bonus", { awarded: "Issued" }).action, /risk/);
});
test("closure ranges for points and unconfirmed fee refund", () => {
  assert.equal(solve("close").headline, "−$35 if closed");
  assert.equal(
    solve("close", { preserve: "Preserved" }).headline,
    "$65 if closed",
  );
  assert.equal(
    solve("close", { preserve: "Unknown", confirmed: "Unknown" }).headline,
    "−$130 to $65 if closed",
  );
});
test("household assignment avoids duplicate rewards and uneconomical fees", () => {
  assert.equal(solve("household").headline, "$37 best net value");
  assert.equal(
    solve("household", { allowB: "Unknown" }).headline,
    "$20 best net value",
  );
  assert.equal(
    solve("household", { lock: "Reserve for X" }).headline,
    "$20 best net value",
  );
  assert.equal(
    solve("household", { feeA: "21", feeB: "18" }).headline,
    "$0 best net value",
  );
  for (let row of assign(50, 60, 30, 40, 0, 0, "Best use"))
    assert.ok(row.x !== "A" || row.y !== "A");
});
test("promo payment timing and deferred interest vs zero APR", () => {
  const charge = (patch) =>
    solve("interest", patch)["Potential retroactive charge"];
  assert.equal(charge({}), "$54");
  assert.equal(charge({ payment: "600" }), "$0");
  assert.equal(charge({ payment: "600", when: "91" }), "$54");
  assert.equal(charge({ kind: "True 0% APR" }), "$0");
  assert.equal(charge({ allocation: "Unknown" }), "Unknown");
  assert.equal(charge({ kind: "Installment" }), "Unknown");
});
test("price adjustment subtracts prior refunds, rejects expired or uncertain terms", () => {
  assert.equal(solve("price").headline, "At most $30 more");
  assert.equal(solve("price", { received: "80" }).headline, "No remaining gap");
  for (const patch of [
    { same: "No" },
    { eligible: "Unknown" },
    { today: "2027-02-01" },
  ])
    assert.equal(solve("price", patch).draft, undefined);
});
test("retention nets forgone rewards and flags unplanned spending", () => {
  assert.equal(solve("retain").headline, "$120 incremental value");
  assert.equal(
    solve("retain", { planned: "2500" }).headline,
    "$500 spend shortfall",
  );
  assert.equal(
    solve("retain", { extra: "150" }).headline,
    "−$30 incremental value",
  );
});
test("invalid assumptions fail without estimates", () => {
  for (let quote of ["", "-1", "4.001", "1e3", "1234567890123456"])
    assert.throws(() => solve("rebook", { quote }));
  assert.throws(() => solve("missing", { today: "2026-02-29" }));
  assert.throws(() => solve("interest", { kind: "Other" }));
  assert.throws(() => solve("interest", { days: "1.5" }));
});
test("all CLI examples match the interactive engine, custom inputs require complete data", () => {
  const cli = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, ["dist/cli/cards.cjs", ...args], {
        stdio: "pipe",
      }),
    );
  assert.equal(cli("tools").length, 10);
  for (const t of tools)
    assert.equal(cli("scenario", t.id).headline, solve(t.id).headline);
  const f = "work/synthetic.json";
  writeFileSync(
    f,
    JSON.stringify({ ...defaults(tools[0]), eligible: "Qualifies" }),
  );
  assert.equal(cli("scenario", "rebook", "--input", f).headline, "$80 better");
  writeFileSync(f, '{"quote":"520"}');
  assert.throws(() => cli("scenario", "rebook", "--input", f));
});
