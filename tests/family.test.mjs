import assert from "node:assert/strict";
import test from "node:test";
import { service } from "../server/service.mjs";
import { bestSplit } from "../server/family.mjs";
import { fakeStore, fixtureRequest } from "./host.mjs";
import { hash } from "../server/providers.mjs";

const a = hash("adult-A"),
  b = hash("adult-B"),
  c = hash("adult-C");
const opts = { category: "Dining", cap: 2000, consent: true };
async function setup() {
  let now = Date.UTC(2026, 11, 26);
  const store = fakeStore(),
    run = service(store, fixtureRequest, () => now);
  for (const auth of [a, b, c])
    await run({ op: "create", consent: true, auth });
  const call = (auth, action, fields = {}) =>
    run({ op: "family", auth, action, ...fields });
  async function pair() {
    const { code } = await call(a, "invite", opts);
    return call(b, "accept", { code, consent: true });
  }
  return {
    store,
    run,
    call,
    pair,
    days(n) {
      now += n * 86400000;
    },
  };
}
test("Family compares both allocations with skipping the shared credit and caps each use", () => {
  const organizer = { shared: 5000, other: 1700 },
    partner = { shared: 2000, other: 0 },
    cap = 2000;
  assert.deepEqual(bestSplit({ organizer, partner, cap }), {
    who: "partner",
    total: 3700,
    gain: 2000,
  });
  assert.equal(
    bestSplit({ organizer: partner, partner: organizer, cap }).who,
    "organizer",
  );
  assert.equal(bestSplit({ organizer, partner: null, cap }), null);
  assert.equal(
    bestSplit({ organizer, partner: { shared: 2000, other: 2000 }, cap: 1000 })
      .who,
    "neither",
  );
});
test("Family invites require consent, are single-use and expire in 24 hours", async () => {
  const { call, days, store } = await setup();
  await assert.rejects(
    () => call(a, "invite", { ...opts, consent: false }),
    /Confirm/,
  );
  await assert.rejects(() => call(a, "invite", { ...opts, cap: -1 }), /amount/);
  const { code, rev } = await call(a, "invite", opts);
  assert.ok(!JSON.stringify([...store.rows]).includes(code));
  await assert.rejects(
    () => call(a, "accept", { code, consent: true }),
    /unavailable/,
  );
  await assert.rejects(() => call(b, "accept", { code }), /Confirm/);
  days(1);
  await assert.rejects(
    () => call(b, "accept", { code, consent: true }),
    /unavailable/,
  );
  await call(a, "disconnect", { rev, confirm: true });
  const fresh = await call(a, "invite", opts);
  await assert.rejects(
    () => call(b, "accept", { code, consent: true }),
    /unavailable/,
  );
  const results = await Promise.allSettled(
    [b, c].map((auth) =>
      call(auth, "accept", { code: fresh.code, consent: true }),
    ),
  );
  assert.equal(results.filter((z) => z.status === "fulfilled").length, 1);
  assert.deepEqual(
    (await Promise.all([b, c].map((auth) => call(auth, "status"))))
      .map((z) => z.mode)
      .sort(),
    ["empty", "paired"],
  );
  await assert.rejects(
    () =>
      call(results[0].status === "fulfilled" ? c : b, "accept", {
        code: fresh.code,
        consent: true,
      }),
    /unavailable/,
  );
});
test("Family synchronizes limited estimates, permits one reservation and immediately revokes access", async () => {
  const { call, pair, store } = await setup();
  const initial = await pair();
  const own = await call(a, "plan", {
    rev: initial.rev,
    shared: 2000,
    other: 1700,
    consent: true,
    details: "privateMerchant",
  });
  await assert.rejects(
    () =>
      call(b, "plan", {
        rev: initial.rev,
        shared: 100,
        other: 0,
        consent: true,
      }),
    /changed/,
  );
  const both = await call(b, "plan", {
    rev: own.rev,
    shared: 2000,
    other: 0,
    consent: true,
  });
  assert.deepEqual((await call(a, "status")).best, {
    total: 3700,
    who: "partner",
    gain: 2000,
  });
  assert.ok(!JSON.stringify([...store.rows]).includes("privateMerchant"));
  assert.doesNotMatch(
    JSON.stringify(both),
    /member|ownerRef|digest|bank|blob|wallets/,
  );
  assert.equal((await call(c, "status")).mode, "empty");
  await assert.rejects(() => call(c, "reserve", { rev: both.rev }), /changed/);
  const reservations = await Promise.allSettled(
    [a, b].map((auth) => call(auth, "reserve", { rev: both.rev })),
  );
  assert.equal(reservations.filter((z) => z.status === "fulfilled").length, 1);
  const reserved = await call(b, "status");
  assert.equal(reserved.stage, "reserved");
  await assert.rejects(
    () => call(a, "used", { rev: reserved.rev, confirm: true }),
    /selected adult/,
  );
  const used = await call(b, "used", { rev: reserved.rev, confirm: true });
  await assert.rejects(
    () => call(a, "reserve", { rev: used.rev }),
    /estimates/,
  );
  const update = await call(a, "assign", {
    rev: used.rev,
    assignee: "organizer",
    review: "checked",
  });
  assert.equal((await call(b, "status")).review, "checked");
  await call(a, "disconnect", { rev: update.rev, confirm: true });
  await assert.rejects(
    () =>
      call(b, "assign", {
        rev: update.rev,
        assignee: "partner",
        review: "open",
      }),
    /changed/,
  );
  assert.equal((await call(b, "status")).mode, "empty");
  assert.equal((await call(a, "status")).mode, "empty");
});
test("An expired Family preview hides the board, allows leaving and preserves both independent logins", async () => {
  const { call, pair, days, run } = await setup();
  const { rev } = await pair();
  days(30);
  const paused = await call(b, "status");
  assert.equal(paused.mode, "paused");
  assert.equal(paused.cap, undefined);
  await assert.rejects(
    () => call(a, "plan", { rev, consent: true, shared: 10, other: 0 }),
    /active Family/,
  );
  await call(b, "disconnect", { confirm: true, rev });
  await assert.rejects(() => call(a, "invite", opts), /active Family/);
  assert.equal((await run({ op: "info", auth: b })).tier, "Free");
});
test("Deleting either key prevents access to the shared offer without deleting the other cloud account", async () => {
  for (const [removed, remaining] of [
    [a, b],
    [b, a],
  ]) {
    const { run, call, pair, store } = await setup();
    await pair();
    await run({ auth: removed, op: "delete", revision: "", confirm: true });
    assert.equal((await call(remaining, "status")).mode, "empty");
    assert.equal(store.rows.size, 2);
    assert.doesNotMatch(JSON.stringify([...store.rows]), /familyBoard|joined/);
  }
});

test("An independent Free adult can join, release and retry without touching a private snapshot", async () => {
  const { run, call, pair } = await setup();
  await run({ op: "end", auth: b });
  const snapshot = Buffer.concat([
    Buffer.from("DF01"),
    Buffer.alloc(128),
  ]).toString("base64");
  await run({ op: "upload", auth: a, blob: snapshot, revision: "" });
  const first = await pair();
  assert.equal(first.role, "partner");
  assert.equal((await run({ op: "info", auth: b })).tier, "Free");
  await assert.rejects(() => run({ op: "pull", auth: b }), /No snapshot/);
  const own = await call(a, "plan", {
    rev: first.rev,
    shared: 2000,
    other: 1000,
    consent: true,
  });
  const both = await call(b, "plan", {
    rev: own.rev,
    shared: 500,
    other: 0,
    consent: true,
  });
  const reserve = await call(b, "reserve", { rev: both.rev });
  await assert.rejects(
    () => call(a, "next", { ...opts, rev: reserve.rev, confirm: true }),
    /unreserved/,
  );
  const released = await call(a, "release", { rev: reserve.rev });
  await assert.rejects(
    () => call(b, "next", { ...opts, rev: released.rev, confirm: true }),
    /organizer/,
  );
  const replacement = await call(a, "next", {
    ...opts,
    cap: 5000,
    rev: released.rev,
    confirm: true,
  });
  assert.equal(replacement.best, null);
  assert.equal((await call(b, "status")).cap, 5000);
  assert.equal((await run({ op: "pull", auth: a })).blob, snapshot);
  assert.ok(!JSON.stringify(await call(b, "status")).includes(snapshot));
});
