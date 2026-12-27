import assert from "node:assert/strict";
import test from "node:test";
import { service } from "../server/service.mjs";
import { hash } from "../server/providers.mjs";
import { result } from "../server/outcomes.mjs";
import { fakeStore, fixtureRequest } from "./host.mjs";

const cohort = hash("merchant"),
  now = Date.UTC(2026, 11, 27);
test("Outcome benchmark suppresses counts below 20 current reports and excludes unresolved or expired reports", () => {
  const rows = {};
  for (let i = 0; i < 20000; i++) {
    rows[i] = { at: now - i, posted: i % 4 !== 0 };
    if (i < 19) assert.deepEqual(result(rows, now), { sufficient: false });
  }
  assert.deepEqual(result(rows, now), {
    sufficient: true,
    posted: 15000,
    count: 20000,
    percent: 75,
  });
  const subset = Object.values(rows).slice(0, 19);
  subset.push(
    { at: now - 90 * 86400000, posted: true },
    { at: now + 1, posted: false },
    { at: now, posted: null },
  );
  assert.deepEqual(result(subset, now), { sufficient: false });
  subset.push({ at: now - 90 * 86400000 + 1, posted: true });
  assert.deepEqual(result(subset, now), {
    sufficient: true,
    count: 20,
    posted: 15,
    percent: 75,
  });
});
test("Outcome credentials, consent, deduplication, group isolation, withdrawal, deletion and expiry", async () => {
  let at = now;
  const store = fakeStore(),
    run = service(store, fixtureRequest, () => at);
  const keys = Array.from({ length: 21 }, (_, i) => hash("key-" + i));
  const query = (i, action = "lookup", extra = {}) =>
    run({ op: "outcomes", auth: keys[i], action, cohort, ...extra });
  const share = (i, posted) => query(i, "share", { consent: true, posted });
  await assert.rejects(query(0), /not recognized/);
  for (const auth of keys) await run({ op: "create", auth, consent: true });
  await assert.rejects(query(0, "share", { posted: true }), /confirm/);
  await assert.rejects(share(0, "false"), /confirm/);
  await assert.rejects(query(0, "lookup", { cohort: "real store" }), /valid/);
  for (let i = 0; i < 19; i++) await share(i, true);
  await share(0, false);
  assert.deepEqual(await query(0), { sufficient: false, contributed: true });
  assert.deepEqual(await query(19), { sufficient: false, contributed: false });
  assert.deepEqual(await share(19, true), {
    sufficient: true,
    contributed: true,
    count: 20,
    posted: 19,
    percent: 95,
  });
  assert.deepEqual(await query(0, "lookup", { cohort: hash("other") }), {
    sufficient: false,
    contributed: false,
  });
  await query(0, "withdraw", { confirm: true });
  assert.deepEqual(await query(0), { sufficient: false, contributed: false });
  await share(20, true);
  assert.equal((await query(20)).percent, 100);
  await run({ op: "delete", auth: keys[20], confirm: true, revision: "" });
  assert.equal((await query(19)).sufficient, false);
  at += 90 * 86400000;
  assert.deepEqual(await query(19), { sufficient: false, contributed: false });
});
test("Concurrent withdrawal fences an in-flight first contribution", async () => {
  const store = fakeStore(),
    auth = hash("racing-member"),
    run = service(store, fixtureRequest, () => now);
  await run({ op: "create", auth, consent: true });
  const query = (extra) => run({ op: "outcomes", auth, cohort, ...extra });
  const write = store.write;
  let raced = false;
  store.write = async (path, data, etag) => {
    if (path.startsWith("observations/") && !raced) {
      raced = true;
      await query({ action: "withdraw", confirm: true });
    }
    return write(path, data, etag);
  };
  await assert.rejects(
    query({ action: "share", posted: true, consent: true }),
    /Conflict/,
  );
  assert.deepEqual(await query({ action: "lookup" }), {
    sufficient: false,
    contributed: false,
  });
});
