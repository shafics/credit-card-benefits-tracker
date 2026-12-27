import { hash, requireThat } from "./providers.mjs";
const recent = (o, now) =>
  typeof o?.posted === "boolean" &&
  Number.isSafeInteger(o.at) &&
  o.at <= now &&
  now - o.at < 90 * 86400000;
const pathFor = (id) => "observations/" + id + ".json";
const member = (id, ref) => hash("response/" + id + "/" + ref);
export function result(rows, now) {
  const current = Object.values(rows).filter((r) => recent(r, now));
  const count = current.length;
  if (count < 20) return { sufficient: false };
  const posted = current.filter((x) => x.posted).length;
  return {
    sufficient: true,
    count,
    posted,
    percent: Math.round((1000 * posted) / count) / 10,
  };
}
export async function removeOutcomes(store, r, reference) {
  for (const id of r.reports || []) {
    const path = pathFor(id),
      obj = await store.read(path);
    // A first report may have reserved a slot but not written its group yet.
    // Mark even an absent group so that pending writes lose their CAS.
    const rows = obj?.data || {};
    delete rows[member(id, reference)];
    await store.write(path, rows, obj?.etag || null);
  }
}
export async function outcomes({ store, body, reference, now, r, save }) {
  const { cohort, action } = body;
  if (action === "withdraw" && body.confirm === true) {
    await removeOutcomes(store, r, reference);
    delete r.reports;
    await save();
    return { removed: true };
  }
  requireThat(
    typeof cohort === "string" && /^[a-f0-9]{64}$/.test(cohort),
    400,
    "Select a valid property, channel and rule.",
  );
  const path = pathFor(cohort),
    obj = await store.read(path);
  const data = Object.fromEntries(
    Object.entries(obj?.data || {}).filter(([, o]) => recent(o, now)),
  );
  const key = member(cohort, reference);
  if (action === "share") {
    requireThat(
      body.consent === true && typeof body.posted === "boolean",
      400,
      "Review and confirm your contribution.",
    );
    requireThat(
      Object.keys(data).length < 20000 || data[key],
      409,
      "This group is full.",
    );
    if (!r.reports?.includes(cohort)) {
      requireThat(
        (r.reports?.length || 0) < 40,
        400,
        "Contribution limit reached.",
      );
      r.reports = [...(r.reports || []), cohort];
    }
    // Check the account revision on replacements too. A stale key cannot
    // reinsert a report after a concurrent withdrawal or account deletion.
    await save();
    data[key] = { posted: body.posted, at: now };
    await store.write(path, data, obj?.etag || null);
  } else requireThat(action === "lookup", 400, "Choose a supported action.");
  return { ...result(data, now), contributed: !!data[key] };
}
