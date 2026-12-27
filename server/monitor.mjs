import { readFeed, requireThat, hash } from "./providers.mjs";
// The schedule index carries only a random-looking wallet locator. Each
// enrollment is explicit and distinct from the normal on-demand bank link.
export const jobPath = (path) => "jobs/" + path.slice("wallets/".length);
export const configured = () =>
  /^[a-f0-9]{64}$/.test(process.env.CARDGUARD_SCHEDULE_KEY || "") &&
  !!process.env.CRON_SECRET;
export const scheduleStatus = (r) => ({
  available: configured(),
  enabled: !!r.watch,
  checked: r.watch?.checked || 0,
  failed: !!r.watch?.failed,
  ready: !!r.watch?.queue,
  total: r.watch?.total || 0,
  changed: r.watch?.changed || 0,
});
export async function removeJob(store, path) {
  const index = await store.read(jobPath(path));
  if (index && !(await store.read(path))?.data.watch)
    await store.erase(jobPath(path), index.etag);
}
export async function monitorAction({
  store,
  path,
  r,
  body,
  auth,
  reference,
  protect,
  unprotect,
  save,
  info,
}) {
  if (body.op === "watch.off") {
    delete r.watch;
    const next = await save();
    await removeJob(store, path);
    return next;
  }
  requireThat(
    configured() && r.bank && info().tier === "Pro",
    403,
    "A bank link, active access and a configured daily worker are required.",
  );
  const key = process.env.CARDGUARD_SCHEDULE_KEY;
  if (body.op === "watch.read") {
    requireThat(r.watch?.queue, 404, "No scheduled feed yet.");
    return { status: info(), feed: JSON.parse(unprotect(key, r.watch.queue)) };
  }
  requireThat(
    body.op === "watch.on" && body.consent === true && !r.watch,
    400,
    "Confirm scheduled bank checks first.",
  );
  r.watch = { access: protect(key, unprotect(auth, r.bank)), reference };
  const index = await store.read(jobPath(path));
  if (!index) await store.write(jobPath(path), { active: true }, null);
  const next = await save();
  // A cron may have removed the new index just before the wallet write.
  if (!(await store.read(jobPath(path))))
    await store.write(jobPath(path), { active: true }, null);
  return next;
}
export async function checkOne({
  store,
  path,
  request = fetch,
  now = Date.now(),
  entitlement,
  protect,
  unprotect,
}) {
  const x = await store.read(path),
    r = x?.data;
  if (!r?.watch || !r.bank) {
    await removeJob(store, path);
    return "removed";
  }
  if (!entitlement(r, now, r.watch.reference)) {
    delete r.watch;
    await store.write(path, r, x.etag);
    await removeJob(store, path);
    return "expired";
  }
  if (
    !configured() ||
    now - (r.last || 0) < 3600000 ||
    r.watch.run === new Date(now).toISOString().slice(0, 10)
  )
    return "skipped";
  const key = process.env.CARDGUARD_SCHEDULE_KEY;
  const run = new Date(now).toISOString().slice(0, 10);
  r.last = now;
  r.watch.run = run;
  // Conditional reservation prevents concurrent manual and scheduled refreshes.
  await store.write(path, r, x.etag);
  const active = await store.read(path);
  if (active?.data.watch?.run !== run) return "skipped";
  const { data: w, etag } = active;
  const job = w.watch;
  try {
    const feed = await readFeed(request, unprotect(key, job.access));
    const before = job.queue ? JSON.parse(unprotect(key, job.queue)) : null;
    const fingerprint = (t) =>
      hash([t.id, t.date, t.amount, t.direction].join("/"));
    const known = new Set(
      before?.accounts.flatMap((a) => a.rows.map(fingerprint)),
    );
    const rows = feed.accounts.flatMap((a) => a.rows);
    const queue = protect(key, JSON.stringify(feed));
    if (queue.length > 1250000) throw Error("Oversize");
    job.checked = now;
    job.failed = false;
    job.queue = queue;
    job.total = rows.length;
    job.changed = rows.filter((t) => !known.has(fingerprint(t))).length;
  } catch {
    job.failed = true;
  }
  // A concurrent stop or delete always beats a pending response.
  await store.write(path, w, etag);
  return job.failed ? "failed" : "checked";
}
