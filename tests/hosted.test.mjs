import assert from "node:assert/strict";
import test from "node:test";
import {
  normalize,
  directory,
  claim,
  setupURL,
  readFeed,
  hash,
} from "../server/providers.mjs";
import { service, httpHandler } from "../server/service.mjs";
import { fixtureCode, fixtureRequest, fakeStore, sample } from "./host.mjs";
import {
  demo,
  makeKey,
  authFor,
  pack,
  unpack,
  bankRows,
} from "../work/test.cjs";
const create = { op: "create", consent: true };
const auth = hash("fixture");
test("validates claim hosts and paths and rejects redirects and unsafe access locations", async () => {
  for (const url of [
    "http://bridge.simplefin.org/simplefin/claim/fake",
    "https://example.com/simplefin/claim/secret",
    "https://bridge.simplefin.org/simplefin/claim/../test",
    "https://bridge.simplefin.org/simplefin/claim/abc?redirect=1",
  ])
    assert.throws(() => setupURL(Buffer.from(url).toString("base64")));
  await assert.rejects(() =>
    claim(
      async () => new Response("https://fake:pass@example.org/simplefin"),
      fixtureCode,
    ),
  );
  await assert.rejects(() =>
    claim(async () => new Response("redirect", { status: 302 }), fixtureCode),
  );
  await assert.rejects(() =>
    readFeed(fixtureRequest, "https://abc:xyz@another.example/simplefin"),
  );
});
test("normalization omits balances, unknown currencies, pending rows, excess precision and repeated IDs", () => {
  let t = structuredClone(sample),
    a = t.accounts[0];
  a.transactions.push(a.transactions[0], {
    ...a.transactions[0],
    id: "extra",
    amount: "1.001",
  });
  t.accounts.push({ ...a, currency: "CAD" });
  const feed = normalize(t, false),
    rows = feed.accounts[0].rows;
  assert.deepEqual(
    rows.map((x) => [x.amount, x.direction]),
    [
      [2345, "out"],
      [450, "in"],
    ],
  );
  assert.equal(feed.skipped, 4);
  assert.equal(feed.warnings[0], "Test provider warning");
  assert.doesNotMatch(JSON.stringify(feed), /acct1|2222.22|row1/);
});
test("read-only token is encrypted on server and excluded from client and exports", async () => {
  const data = fakeStore(),
    api = service(data, fixtureRequest);
  await api({ ...create, auth });
  await assert.rejects(() => api({ op: "link", auth, setup: fixtureCode }));
  const link = await api({
    op: "link",
    auth,
    consent: true,
    setup: fixtureCode,
  });
  assert.ok(link.linked);
  const { feed } = await api({ op: "feed", auth });
  assert.equal(feed.demo, false);
  assert.doesNotMatch(
    JSON.stringify([...data.rows, ...[feed, link]]),
    /synthetic|simplefin.org|acct1/,
  );
  await assert.rejects(() => api({ op: "feed", auth }), /hour/);
  await api({ op: "unlink", auth });
  await assert.rejects(() => api({ op: "feed", auth }), /Link/);
  assert.equal([...data.rows.values()][0].data.bank, undefined);
});
test("demo cannot contaminate ledger, review rows are idempotent and exclude descriptions", () => {
  const w = demo();
  w.demo = false;
  const feed = normalize(sample, true),
    ids = new Set(feed.accounts[0].rows.map((t) => t.id));
  const add = () => bankRows(w, feed, 0, w.accounts[0].id, "Alex", ids);
  assert.throws(add);
  feed.demo = false;
  const rows = add();
  assert.equal(rows.length, 2);
  assert.ok(rows.every((t) => t.type === "review"));
  assert.doesNotMatch(JSON.stringify(rows), /Bakery|Adjustment|5462/);
  w.events.push(...rows);
  assert.throws(add);
});
test("cloud sync is encrypted, isolated, conditional, exportable after downgrade and deletable", async () => {
  const store = fakeStore(),
    run = service(store, fixtureRequest),
    key = makeKey(),
    secret = await authFor(key);
  const api = (op, body = {}) => run({ op, auth: secret, ...body });
  await assert.rejects(() => api("create"));
  await api("create", { consent: true });
  await assert.rejects(() => api("create", { consent: true }));
  await assert.rejects(() =>
    api("upload", { revision: "", blob: "not encrypted" }),
  );
  const blob = await pack(demo(), key);
  const [a, b] = await Promise.allSettled([
    api("upload", { revision: "", blob }),
    api("upload", { revision: "", blob }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), ["fulfilled", "rejected"]);
  assert.ok(!JSON.stringify([...store.rows]).includes("Atlas"));
  await assert.rejects(() => run({ op: "pull", auth }));
  const copy = await api("pull");
  assert.equal((await unpack(copy.blob, key)).events.length, 10);
  await assert.rejects(() => unpack(copy.blob, makeKey()));
  await api("end");
  await assert.rejects(
    () => api("upload", { blob, revision: copy.revision }),
    /inactive/,
  );
  assert.equal((await api("pull")).blob, blob);
  await assert.rejects(() => api("delete", { confirm: true, revision: "" }));
  await api("delete", { confirm: true, revision: copy.revision });
  assert.equal(store.rows.size, 0);
  await assert.rejects(() => api("info"));
});
test("time limits and extensions are enforced server-side even with a forged plan field", async () => {
  let now = 1e12,
    grant = {};
  const api = service(fakeStore(), fixtureRequest, () => now, grant);
  const plan = await api({ ...create, auth });
  now = plan.expires;
  assert.equal((await api({ op: "info", auth })).tier, "Free");
  await assert.rejects(
    () =>
      api({ op: "link", setup: fixtureCode, consent: true, auth, tier: "Pro" }),
    /inactive/,
  );
  grant[plan.reference] = now + 1e6;
  assert.equal((await api({ op: "info", auth })).tier, "Pro");
  now += 1e6;
  assert.equal((await api({ op: "info", auth })).tier, "Free");
});
test("unavailable sources and missing markup cannot imply participation", async () => {
  const api = service(fakeStore(), fixtureRequest);
  const example = await api({ op: "directory", kind: "dining" });
  assert.equal(example.entries.length, 4);
  assert.throws(() =>
    directory("<script>Hilton then Aspire Card</script>", "hotel"),
  );
  await assert.rejects(() => api({ op: "directory", kind: "hotel" }));
  await assert.rejects(() => api({ op: "directory", kind: "url" }));
});
test("no cross-site requests or GET operations and no caching of private responses", async () => {
  const handle = httpHandler(service(fakeStore(), fixtureRequest), [
    "https://depthfirst.dev",
  ]);
  for (const [method, origin, status] of [
    ["GET", "https://depthfirst.dev", 405],
    ["POST", "https://example.org", 403],
    ["POST", "https://depthfirst.dev", 200],
  ]) {
    let headers = {},
      res = {
        setHeader(k, v) {
          headers[k] = v;
        },
        end() {},
      };
    await handle(
      {
        method,
        headers: { origin, "content-type": "application/json" },
        body: { op: "demo" },
      },
      res,
    );
    assert.equal(res.statusCode, status);
    assert.match(headers["Cache-Control"], /no-store/);
  }
});
