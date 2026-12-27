import test from "node:test";
import assert from "node:assert/strict";
import {
  audit,
  demo,
  schema,
  trackRecovery,
  recoverySummary,
  transactionClass,
  bankMatch,
  applyMatches,
  alerts,
  plus,
} from "../work/test.cjs";
function fixture() {
  const w = demo(),
    c = audit(w).list.find((c) => c.check);
  const t = {
    id: "verified1",
    date: w.asOf,
    direction: "in",
    amount: 1000,
    label: "Streaming Credit",
  };
  const { label, ...rest } = t;
  const e = {
    ...rest,
    account: c.a.id,
    holder: c.a.holders[0],
    source: "statement",
    type: "review",
  };
  const posting = applyMatches(w, [e], [t], c.a.id, true)[0];
  return { w: trackRecovery(w, c), c, t, e, posting };
}
test("recovery needs a new posting, contact and an explicit issuer decision", () => {
  const { w, c, posting } = fixture();
  const r = w.recovery[0];
  assert.equal(trackRecovery(w, c), w);
  assert.equal(recoverySummary(w).cases[0].gap, 1000);
  w.events.push(posting);
  assert.equal(recoverySummary(w).cases[0].state, "Posted without contact");
  r.contacted = w.asOf;
  assert.equal(recoverySummary(w).cases[0].state, "Posted after contact");
  r.proof = {
    date: w.asOf,
    amount: 1000,
    credit: posting.id,
    method: "Letter",
  };
  w.subscriptionPaid = 500;
  const res = recoverySummary(schema.parse(w));
  assert.deepEqual([res.recovered, res.net, res.roi], [1000, 500, 100]);
  assert.equal(recoverySummary(w, "2026-11").recovered, 0);
  r.proof.credit = c.events[1].id;
  assert.equal(recoverySummary(w).recovered, 0);
  r.proof.credit = posting.id;
  posting.source = "manual";
  assert.equal(recoverySummary(w).recovered, 0);
  posting.source = "statement";
  w.events.push({ ...posting, id: "reversal1", type: "reversal" });
  const after = recoverySummary(w);
  assert.equal(
    alerts(w).find((a) => a.reason === "Reopened after reversal").when,
    w.asOf,
  );
  assert.deepEqual(
    [after.recovered, after.net, after.roi, after.cases[0].state],
    [0, -500, -100, "Reopened after reversal"],
  );
  w.events.push({ ...posting, id: "other" });
  assert.equal(recoverySummary(w).recovered, 0);
});
test("classification and opt-in matches reject ambiguous, duplicate and unrelated rows", () => {
  const { w, c, e, t, posting } = fixture(),
    account = e.account;
  assert.equal(posting.rule, c.r.id);
  assert.equal(posting.group, c.group);
  assert.equal(
    transactionClass({ ...t, label: "Streaming refund credit" }),
    "Other inflow",
  );
  assert.equal(
    transactionClass({ ...t, label: "Membership fee", direction: "out" }),
    "Possible fee",
  );
  for (const delta of [
    { amount: 999 },
    { label: "Credit" },
    { label: "Streaming refund credit" },
    { date: plus(t.date, 1) },
    { id: w.events[0].id },
  ])
    assert.equal(bankMatch(w, { ...t, ...delta }, account), undefined);
  assert.equal(bankMatch(w, t, "other"), undefined);
  assert.equal(bankMatch(w, t, account, [c, c]), undefined);
  assert.deepEqual(applyMatches(w, [e], [t], account, false), [e]);
  const next = { ...e, id: "another" };
  assert.deepEqual(
    applyMatches(w, [e, next], [t, { ...t, id: "another" }], account, true),
    [e, next],
  );
  assert.equal(
    bankMatch(
      w,
      { ...t, label: "Streaming reversal", direction: "out" },
      account,
    ).type,
    "reversal",
  );
});
test("timed reminders resolve with posted evidence and respect follow-up dates", () => {
  const { w, posting } = fixture();
  const due = (day) => alerts(w, day).filter((a) => a.id.startsWith("case-"));
  assert.equal(due(w.asOf).length, 1);
  w.recovery[0].contacted = w.asOf;
  assert.equal(due(plus(w.asOf, 6)).length, 0);
  assert.equal(due(plus(w.asOf, 7)).length, 1);
  w.events.push(posting);
  assert.equal(due(plus(w.asOf, 8)).length, 0);
});
