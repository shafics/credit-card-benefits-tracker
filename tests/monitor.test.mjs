import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  service,
  entitlement,
  protect,
  unprotect,
} from "../server/service.mjs";
import { checkOne, jobPath, configured } from "../server/monitor.mjs";
import { hash } from "../server/providers.mjs";
import { fakeStore, fixtureCode, fixtureRequest, sample } from "./host.mjs";
import cron from "../api/monitor.js";

const day = 86400000;
const start = Date.UTC(2026, 11, 27, 12);
const scheduleKey = randomBytes(32).toString("hex");
const cronSecret = randomBytes(32).toString("hex");
const active = () => {
  process.env.CARDGUARD_SCHEDULE_KEY = scheduleKey;
  process.env.CRON_SECRET = cronSecret;
};
const consent = { consent: true };
const auth = hash("monitor synthetic key");
const path = "wallets/" + hash("vault1:" + auth) + ".json";
const index = jobPath(path);

async function setup({ link = true, enroll = true } = {}) {
  active();
  const store = fakeStore();
  const ctx = { store, now: start, calls: 0, respond: fixtureRequest };
  const request = async (url, opt) => {
    if (url.includes("/accounts?")) {
      ctx.calls++;
      return ctx.respond(url, opt);
    }
    return fixtureRequest(url, opt);
  };
  const call = service(store, request, () => ctx.now);
  ctx.api = (op, data = {}) => call({ auth, op, ...data });
  ctx.check = () =>
    checkOne({
      path,
      store,
      now: ctx.now,
      request,
      protect,
      unprotect,
      entitlement: (r, n, ref) => entitlement(r, n, ref).tier === "Pro",
    });
  ctx.wallet = async () => (await store.read(path))?.data;
  const profile = await ctx.api("create", consent);
  ctx.expires = profile.expires;
  if (link) await ctx.api("link", { ...consent, setup: fixtureCode });
  if (enroll) await ctx.api("watch.on", consent);
  return ctx;
}
test("linking alone grants no scheduled consent, one opt-in, no other wallet access and reversible opt-out", async () => {
  const x = await setup({ link: false, enroll: false });
  await assert.rejects(x.api("watch.on", consent), /bank link/);
  await x.api("link", { ...consent, setup: fixtureCode });
  assert.equal((await x.api("info")).watch.enabled, false);
  await assert.rejects(x.api("watch.on"), /Confirm/);
  assert.equal(await x.check(), "removed");
  assert.equal(x.calls, 0);
  const status = await x.api("watch.on", consent);
  assert.ok(status.watch.enabled && !status.watch.ready);
  await assert.rejects(x.api("watch.on", consent), /Confirm/);
  await assert.rejects(x.api("watch.read"), /No scheduled/);
  assert.deepEqual((await x.store.read(index)).data, { active: true });
  assert.equal(await x.check(), "checked");
  await assert.rejects(
    x.api("watch.read", { auth: hash("another wallet") }),
    /recognized/,
  );
  const stopped = await x.api("watch.off");
  assert.equal(stopped.linked, true);
  assert.equal(stopped.watch.enabled, false);
  assert.equal((await x.wallet()).watch, undefined);
  assert.equal(await x.store.read(index), undefined);
  await assert.rejects(x.api("watch.read"), /No scheduled/);
  assert.equal(await x.check(), "removed");
  assert.equal(x.calls, 1);
});
test("daily worker picks up posted data once, keeps it encrypted and detects later corrections", async () => {
  const x = await setup();
  assert.equal(await x.check(), "checked");
  const response = await x.api("watch.read");
  assert.equal(response.status.watch.checked, start);
  assert.equal(response.status.watch.total, 2);
  assert.equal(response.status.watch.changed, 2);
  assert.equal(response.feed.accounts[0].rows.length, 2);
  assert.equal(response.feed.accounts[0].rows[0].label, "Sample Bakery");
  assert.equal(response.feed.accounts[0].rows[0].amount, 2345);
  const storage = JSON.stringify([...x.store.rows]);
  for (const value of [
    "Sample Bakery",
    "fake:synthetic",
    "simplefin.org",
    "Test account",
    scheduleKey,
    cronSecret,
    auth,
    fixtureCode,
  ]) {
    assert.ok(!storage.includes(value));
    assert.ok(!JSON.stringify(response.status).includes(value));
  }
  assert.equal(await x.check(), "skipped");
  await assert.rejects(x.api("feed"), /hour/);
  x.now += 3600001;
  assert.equal(await x.check(), "skipped");
  assert.equal(x.calls, 1);
  x.now = start + day;
  assert.equal(await x.check(), "checked");
  assert.equal((await x.api("info")).watch.changed, 0);
  const next = structuredClone(sample);
  next.accounts[0].transactions[0].amount = "-24.00";
  x.respond = async () => Response.json(next);
  x.now += day;
  assert.equal(await x.check(), "checked");
  const latest = await x.api("watch.read");
  assert.equal(latest.status.watch.changed, 1);
  assert.equal(latest.feed.accounts[0].rows[0].amount, 2400);
});
test("concurrent workers reserve one fetch and respect manual refresh cooldown", async () => {
  const x = await setup();
  await x.api("feed");
  assert.equal(await x.check(), "skipped");
  x.now += 3600000;
  const outcomes = await Promise.allSettled([x.check(), x.check()]);
  assert.equal(outcomes.filter((r) => r.value === "checked").length, 1);
  assert.equal(x.calls, 2);
  assert.ok((await x.api("info")).watch.ready);
});
test("expired plan removes scheduler access before another request and keeps export access separate", async () => {
  const x = await setup();
  await x.check();
  x.now = x.expires;
  await assert.rejects(x.api("watch.read"), /active access/);
  assert.equal(await x.check(), "expired");
  const info = await x.api("info");
  assert.equal(info.tier, "Free");
  assert.equal(info.watch.enabled, false);
  assert.equal(await x.store.read(index), undefined);
  assert.equal((await x.wallet()).watch, undefined);
  assert.equal(x.calls, 1);
  await assert.rejects(
    x.api("watch.on", { ...consent, tier: "Pro" }),
    /active access/,
  );
});
test("provider failure preserves the date of the last successful feed, then recovers", async () => {
  const x = await setup();
  await x.check();
  x.now += day;
  x.respond = async () => new Response("unavailable", { status: 503 });
  assert.equal(await x.check(), "failed");
  const status = (await x.api("info")).watch;
  assert.equal(status.failed, true);
  assert.equal(status.checked, start);
  assert.equal(await x.check(), "skipped");
  x.now += day;
  x.respond = fixtureRequest;
  assert.equal(await x.check(), "checked");
  const fresh = (await x.api("info")).watch;
  assert.equal(fresh.failed, false);
  assert.equal(fresh.checked, x.now);
});
for (const action of ["watch.off", "unlink", "end", "delete"]) {
  test(
    "in-flight daily response cannot restore data after " + action,
    async () => {
      const x = await setup();
      const entered = Promise.withResolvers(),
        finish = Promise.withResolvers();
      x.respond = async (...args) => {
        entered.resolve();
        await finish.promise;
        return fixtureRequest(...args);
      };
      const pending = x.check();
      await entered.promise;
      try {
        await x.api(action, { confirm: true, revision: "" });
      } finally {
        finish.resolve();
      }
      const attempt = await Promise.allSettled([pending]);
      // A storage conflict or an explicit skip are both safe outcomes.
      if (attempt[0].status === "rejected")
        assert.match(attempt[0].reason.message, /Conflict/);
      else assert.notEqual(attempt[0].value, "checked");
      const result = await x.wallet();
      assert.equal(result?.watch, undefined);
      if (action !== "watch.off") assert.equal(result?.bank, undefined);
      if (action === "delete") assert.equal(result, undefined);
      assert.equal(await x.store.read(index), undefined);
      assert.equal(await x.check(), "removed");
      assert.equal(x.calls, 1);
    },
  );
}
test("missing credentials and invalid cron authorization never fetch or return a queue", async () => {
  const x = await setup();
  await x.check();
  x.now += day;
  async function invoke(method, authorization) {
    const res = { setHeader() {}, end() {} };
    await cron({ method, headers: { authorization } }, res);
    assert.equal(res.statusCode, 403);
  }
  await invoke("GET", "Bearer unrelated");
  await invoke("POST", "Bearer " + cronSecret);
  for (const field of ["CARDGUARD_SCHEDULE_KEY", "CRON_SECRET"]) {
    active();
    delete process.env[field];
    assert.equal(configured(), false);
    await invoke("GET", "Bearer " + cronSecret);
    assert.equal(await x.check(), "skipped");
    await assert.rejects(x.api("watch.read"), /configured daily/);
  }
  process.env.CARDGUARD_SCHEDULE_KEY = "not-a-valid-key";
  assert.equal(configured(), false);
  await x.api("watch.off");
  await assert.rejects(x.api("watch.on", consent), /configured daily/);
  assert.equal(x.calls, 1);
  active();
});
