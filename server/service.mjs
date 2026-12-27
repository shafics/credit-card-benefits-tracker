import { billingInfo, billingAction } from "./billing.mjs";
import { family } from "./family.mjs";
import { removeOutcomes, outcomes } from "./outcomes.mjs";
import { scheduleStatus, monitorAction, removeJob } from "./monitor.mjs";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  hash,
  Problem,
  requireThat,
  claim,
  demoFeed,
  readFeed,
  fetchDirectory,
} from "./providers.mjs";
const conflict =
  "Your cloud snapshot changed. Load the latest version before saving. Keep a backup of this tab first.";
const ttl = 30 * 86400000;
const cooldown = 3600000;

// The client's opaque bearer is independent of the local wallet encryption key.
// Its lookup digest is all we need to find state. Provider secrets are sealed separately.
export function protect(secret, access) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(secret, "hex"), iv);
  return Buffer.concat([
    iv,
    cipher.update(access, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
export function unprotect(secret, packed) {
  const b = Buffer.from(packed, "base64");
  const d = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(secret, "hex"),
    b.subarray(0, 12),
  );
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString(
    "utf8",
  );
}
export function entitlement(record, now, reference = "", grants = {}) {
  const grant = grants[reference];
  const extended = Number.isSafeInteger(grant) && grant > record.created + ttl;
  const expires = extended ? grant : record.created + ttl;
  const pro = !record.ended && expires > now;
  return billingInfo(record, now, {
    watch: scheduleStatus(record),
    reference,
    extended,
    tier: pro ? "Pro" : "Free",
    expires,
    linked: !!record.bank,
    refreshAt: record.last ? record.last + cooldown : 0,
    updated: record.updated || 0,
    revision: record.revision || "",
  });
}
export function service(store, request = fetch, clock = Date.now, grants = {}) {
  const cache = new Map();
  async function cached(key, run) {
    let old = cache.get(key);
    if (old && old.expires > clock()) return old.promise;
    let promise = run().catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, { promise, expires: clock() + 900000 });
    return promise;
  }
  return async (body) => {
    const { op, auth } = body;
    if (op === "directory") {
      requireThat(
        ["hotel", "dining"].includes(body.kind),
        400,
        "Unsupported program.",
      );
      return cached(body.kind, () => fetchDirectory(request, body.kind));
    }
    if (op === "demo") return cached("demo", () => demoFeed(request));
    requireThat(
      typeof auth === "string" && /^[a-f0-9]{64}$/.test(auth),
      401,
      "Use your private sync key.",
    );
    const path = "wallets/" + hash("vault1:" + auth) + ".json";
    const reference = hash("plan:" + auth).slice(0, 32);
    const now = clock();
    if (op === "create") {
      requireThat(
        body.consent === true,
        400,
        "Agree to start a preview first.",
      );
      const record = { created: now };
      await store.write(path, record, null);
      return entitlement(record, now, reference, grants);
    }
    const found = await store.read(path);
    requireThat(
      found,
      401,
      "Key not recognized. Check your saved key and the site you used.",
    );
    const { data: r, etag } = found;
    const info = () => entitlement(r, clock(), reference, grants);
    const save = async () => {
      await store.write(path, r, etag);
      return info();
    };
    if (op === "info") return info();
    if (typeof op === "string" && op.startsWith("billing."))
      return billingAction({ body, record: r, path, save, request, now });
    if (
      (op === "end" || op === "delete") &&
      (info().paid || (info().billing.enabled && info().billing.blocked))
    )
      throw new Problem(
        409,
        "Manage your subscription in Plans before ending access.",
      );
    const fc = {
      store,
      path,
      found,
      now,
      reference,
      entitlement: (record, ref) => entitlement(record, now, ref, grants),
    };
    if (op === "family") return family({ ...fc, body });
    if (op === "outcomes")
      return outcomes({ store, body, reference, now, r, save });
    if (typeof op === "string" && op.startsWith("watch."))
      return monitorAction({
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
      });
    if (op === "pull") {
      requireThat(r.blob, 404, "No snapshot has been uploaded yet.");
      return { ...info(), blob: r.blob };
    }
    if (op === "delete") {
      requireThat(
        body.confirm === true && body.revision === info().revision,
        409,
        conflict,
      );
      if (r.joined)
        await family({
          ...fc,
          body: { action: "disconnect", confirm: true },
          deleting: true,
        });
      if (r.reports) await removeOutcomes(store, r, reference);
      await store.erase(path, etag);
      if (r.watch) await removeJob(store, path);
      return { deleted: true };
    }
    if (op === "unlink" || op === "end") {
      const hadJob = !!r.watch;
      delete r.watch;
      delete r.bank;
      delete r.last;
      if (op === "end") r.ended = true;
      const result = await save();
      if (hadJob) await removeJob(store, path);
      return result;
    }
    requireThat(
      info().tier === "Pro",
      403,
      "Pro is inactive. You can still download or delete your snapshot.",
    );
    if (op === "upload") {
      requireThat(body.revision === info().revision, 409, conflict);
      requireThat(
        typeof body.blob === "string" &&
          body.blob.length >= 84 &&
          body.blob.length <= 2800000 &&
          body.blob.length % 4 === 0 &&
          /^REYwM[A-Za-z0-9+/]*={0,2}$/.test(body.blob) &&
          Buffer.from(body.blob, "base64").subarray(0, 4).toString() === "DF01",
        400,
        "Use an encrypted CardGuard wallet up to 2.1 MB.",
      );
      r.blob = body.blob;
      r.updated = now;
      r.revision = randomUUID();
      return save();
    }
    if (op === "link") {
      requireThat(
        body.consent === true && !r.bank,
        409,
        "Confirm access or remove the previous link first.",
      );
      const access = await claim(request, body.setup);
      r.bank = protect(auth, access);
      return save();
    }
    if (op === "feed") {
      requireThat(r.bank, 409, "Link SimpleFIN first.");
      requireThat(
        now >= info().refreshAt,
        429,
        "Refresh at most once an hour. Check the next refresh time.",
      );
      const access = unprotect(auth, r.bank);
      r.last = now;
      // Reserve the refresh before fetching to prevent concurrent refreshes.
      const status = await save();
      const feed = await readFeed(request, access);
      return { status, feed };
    }
    throw new Problem(400, "Unknown operation.");
  };
}
export function httpHandler(run, allowed) {
  const window = new Map();
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reply = (status, v) => {
      res.statusCode = status;
      res.end(JSON.stringify(v));
    };
    try {
      requireThat(req.method === "POST", 405, "Use POST.");
      requireThat(
        allowed.includes(req.headers.origin) &&
          /^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""),
        403,
        "Use the CardGuard app on this site.",
      );
      const raw = req.body;
      requireThat(
        raw &&
          typeof raw === "object" &&
          !Array.isArray(raw) &&
          JSON.stringify(raw).length < 2900000,
        400,
        "Invalid request or too much data.",
      );
      const ip =
        req.headers["x-vercel-forwarded-for"] ||
        req.headers["x-real-ip"] ||
        req.socket?.remoteAddress ||
        "shared";
      const now = Date.now();
      if (window.size > 6000)
        for (const [k, v] of window) if (v.end < now) window.delete(k);
      const k = hash(ip) + (raw.op === "create" ? "/create" : "");
      const entry = window.get(k);
      const bucket =
        entry && entry.end >= now ? entry : { end: now + 60000, n: 0 };
      window.set(k, bucket);
      requireThat(
        ++bucket.n <= (raw.op === "create" ? 5 : 80),
        429,
        "Please wait a minute before retrying.",
      );
      reply(200, await run(raw));
    } catch (e) {
      if (e instanceof Problem) return reply(e.status, { error: e.message });
      const name = e?.constructor?.name;
      if (
        ["BlobPreconditionFailedError", "BlobAlreadyExistsError"].includes(name)
      )
        return reply(409, { error: conflict });
      reply(503, {
        error:
          "Service unavailable. Your local wallet is unchanged. Confirm the latest cloud state before retrying.",
      });
    }
  };
}
