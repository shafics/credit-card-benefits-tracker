import { createHash } from "node:crypto";
import { Parser } from "htmlparser2";

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireThat(valid, status, message) {
  if (!valid) throw new Problem(status, message);
}
export const hash = (text) => createHash("sha256").update(text).digest("hex");
const guide = "https://beta-bridge.simplefin.org/info/developers";
const origins = [
  "https://beta-bridge.simplefin.org",
  "https://bridge.simplefin.org",
];
const hotel =
  "https://www.hilton.com/en/p/hilton-honors/resort-credit-eligible-hotels/";
const dining =
  "https://www.americanexpress.com/en-us/account/get-started/gold/explore-benefits";
const clean = (text, n = 100) =>
  typeof text === "string"
    ? text
        .replace(/https?:\/\/\S+/gi, "[link]")
        .replace(/\d(?:[ .-]*\d){5,}/g, "••••")
        .replace(/[\x00-\x1f\u202a-\u202e]/g, " ")
        .trim()
        .slice(0, n)
    : "";
async function receive(request, url, options = {}, max = 3000000) {
  const res = await request(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(9500),
  });
  if (!res.ok || !res.body)
    throw new Problem(
      502,
      "The provider did not return usable data. Check your connection and try later.",
    );
  const reader = res.body.getReader(),
    chunks = [];
  let size = 0;
  while (true) {
    let { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > max) {
      await reader.cancel();
      throw new Problem(
        413,
        "Provider response is too large to review safely.",
      );
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
export function setupURL(code) {
  const message =
    "Use an unused SimpleFIN Bridge setup token. Never enter a bank password.";
  requireThat(
    typeof code === "string" && /^[A-Za-z0-9+/]{20,460}={0,2}$/.test(code),
    400,
    message,
  );
  const url = Buffer.from(code, "base64").toString("utf8");
  requireThat(
    /^https:\/\/(?:beta-)?bridge\.simplefin\.org\/simplefin\/claim\/[a-zA-Z0-9_-]{4,260}$/.test(
      url,
    ),
    400,
    message,
  );
  return url;
}
function accessDetails(raw) {
  const url = new URL(raw);
  requireThat(
    origins.includes(url.origin) &&
      url.username &&
      url.password &&
      /^\/simplefin\/?$/.test(url.pathname) &&
      !url.search &&
      !url.hash,
    502,
    "The provider returned an unsupported endpoint.",
  );
  const basic = Buffer.from(
    decodeURIComponent(url.username) + ":" + decodeURIComponent(url.password),
  ).toString("base64");
  return { origin: url.origin, basic };
}
export async function claim(request, code, sample = false) {
  const url = setupURL(code);
  requireThat(
    /\/DEMO(?:-|$)/i.test(url) === sample,
    400,
    "Use the separate demo for sample connections.",
  );
  const access = (
    await receive(request, url, { method: "POST", body: "" }, 2048)
  ).trim();
  accessDetails(access);
  return access;
}
export async function demoFeed(request) {
  const html = await receive(request, guide);
  const token = html.match(/aHR0cHM6Ly9[A-Za-z0-9+/=]{34,}/)?.[0];
  requireThat(token, 502, "Demo unavailable. No accounts connected.");
  return readFeed(request, await claim(request, token, true), true);
}
export function normalize(data, demo) {
  requireThat(
    Array.isArray(data?.accounts),
    502,
    "Unsupported provider response.",
  );
  let skipped = 0,
    limit = 1500;
  const warnings = [
    ...(Array.isArray(data.errors) ? data.errors : []),
    ...(Array.isArray(data.errlist) ? data.errlist : []),
  ]
    .map(
      (e) =>
        clean(typeof e === "string" ? e : e?.msg || e?.message, 220) ||
        "Review this institution in SimpleFIN.",
    )
    .slice(0, 25);
  const accounts = [],
    seen = new Set();
  for (const a of data.accounts) {
    if (
      !a?.id ||
      a.currency !== "USD" ||
      !Array.isArray(a.transactions) ||
      accounts.length >= 60
    ) {
      skipped++;
      continue;
    }
    const rows = [];
    for (const t of a.transactions) {
      if (
        !t?.id ||
        !Number.isInteger(t.posted) ||
        t.posted <= 0 ||
        t.posted > 4102444800 ||
        t.pending ||
        typeof t.amount !== "string" ||
        !/^-?\d{1,8}(?:\.\d\d?)?$/.test(t.amount) ||
        !limit
      ) {
        skipped++;
        continue;
      }
      const [whole, part = ""] = t.amount.replace("-", "").split(".");
      const amount = Number(whole) * 100 + Number(part.padEnd(2, "0"));
      const id = "sf_" + hash(JSON.stringify([String(a.id), String(t.id)]));
      if (seen.has(id) || !amount) {
        skipped++;
        continue;
      }
      seen.add(id);
      limit--;
      rows.push({
        id,
        amount,
        date: new Date(t.posted * 1000).toISOString().slice(0, 10),
        direction: t.amount.startsWith("-") ? "out" : "in",
        label: clean(t.payee || t.description, 72) || "Unlabeled transaction",
        mcc: /^\d{4}$/.test(String(t.mcc)) ? String(t.mcc) : undefined,
      });
    }
    accounts.push({
      label: clean(a.name, 60) || "Account",
      rows: rows.sort((a, b) => b.date.localeCompare(a.date)),
    });
  }
  return {
    accounts,
    skipped,
    warnings,
    demo,
    checked: new Date().toISOString(),
  };
}
export async function readFeed(request, access, demo = false) {
  const { origin, basic } = accessDetails(access);
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  const text = await receive(
    request,
    origin + "/simplefin/accounts?version=2&start-date=" + since,
    {
      headers: { Authorization: "Basic " + basic, Accept: "application/json" },
    },
    8000000,
  );
  return normalize(JSON.parse(text), demo);
}
export function directory(html, kind) {
  let ignore = 0,
    body = "",
    current;
  const entries = new Map();
  const parser = new Parser({
    onopentag(name, attrs) {
      if (["script", "style", "noscript"].includes(name)) ignore++;
      if (!ignore && name === "a" && attrs.href && kind === "hotel") {
        try {
          const u = new URL(attrs.href, hotel);
          if (
            u.origin === "https://www.hilton.com" &&
            /^\/en\/hotels\/[a-z0-9-]+\/?$/i.test(u.pathname)
          )
            current = { url: u.origin + u.pathname, name: "" };
        } catch {}
      }
    },
    ontext(t) {
      if (!ignore) {
        body += t + " ";
        if (current) current.name += t;
      }
    },
    onclosetag(name) {
      if (["script", "style", "noscript"].includes(name)) ignore--;
      if (name === "a" && current) {
        const name = current.name.replace(/\s+/g, " ").trim();
        if (name && name.length <= 175)
          entries.set(current.url, { name, url: current.url });
        current = undefined;
      }
    },
  });
  parser.end(html);
  body = body.replace(/\s+/g, " ");
  if (kind === "hotel") {
    requireThat(
      /Resort Credit Eligible Hotels/i.test(body) &&
        /Aspire Card/i.test(body) &&
        entries.size >= 50,
      502,
      "Hilton’s participating list could not be verified. No eligibility conclusion.",
    );
  } else {
    const block = body.match(
      /Dining Credit,?\s+earn up to[^.]{1,300}?Gold Card at (.{4,375}?)\.\s*Enrollment required/i,
    )?.[1];
    requireThat(
      block,
      502,
      "The current dining list could not be verified. Check American Express directly.",
    );
    for (const name of block
      .replace(/\s*\(including (.*?)\)/g, ", $1")
      .split(/,\s*(?:and )?|\s+and\s+/)
      .map((n) => n.trim())
      .filter(Boolean)) {
      entries.set(name, { name, url: dining });
    }
    requireThat(
      entries.size >= 2,
      502,
      "Incomplete dining list. Verify with your issuer.",
    );
  }
  return {
    kind,
    entries: [...entries.values()].sort((x, y) => x.name.localeCompare(y.name)),
    source: kind === "hotel" ? hotel : dining,
    checked: new Date().toISOString(),
  };
}
export async function fetchDirectory(request, kind) {
  requireThat(
    ["hotel", "dining"].includes(kind),
    400,
    "Choose a supported program.",
  );
  return directory(
    await receive(request, kind === "hotel" ? hotel : dining),
    kind,
  );
}
