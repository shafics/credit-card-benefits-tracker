import Papa from "papaparse";
import {
  type Account,
  type Entry,
  type Wallet,
  entry,
  day,
  types,
  cents,
  isCash,
  period,
  plus,
  schema,
  packet,
  type Case,
} from "./engine";
import sample from "../examples/household.json";
import csv from "../examples/activity.csv";
export const fields = [
  "date",
  "description",
  "amount",
  "debit",
  "credit",
  "currency",
  "type",
  "rule",
  "group",
  "holder",
  "planned",
  "eligible",
  "id",
] as const;
export type Mapping = Partial<Record<(typeof fields)[number], string>>;
const names: Record<string, string> = {
  date: "date|transaction date|post date|posted date",
  description: "merchant|description|payee|memo",
  debit: "debit|charges",
  credit: "credit|credits",
  id: "id|transaction id|reference",
};
export function rows(s: string) {
  if (s.length > 5000000) throw Error("Choose a CSV under 5 MB.");
  const parsed = Papa.parse<string[]>(s, {
    delimiter: ",",
    skipEmptyLines: "greedy",
    preview: 20002,
  });
  const [h, ...lines] = parsed.data;
  if (
    !h ||
    h.length > 60 ||
    h.length < 2 ||
    h.some((k) => k.length > 60 || !k.trim() || /\d{5}/.test(k)) ||
    parsed.errors.length ||
    lines.length > 20000 ||
    lines.some((l) => l.length !== h.length || l.some((c) => c.length > 1500))
  )
    throw Error(
      "Check CSV size, headers, quoted fields and row widths. Maximum 20,000 rows.",
    );
  const header = h.map((c) => c.trim().toLowerCase());
  if (new Set(header).size !== header.length)
    throw Error("Rename duplicate headers.");
  const map: Mapping = {};
  fields.forEach((k) => {
    map[k] = header.find((v) => (names[k] || k).split("|").includes(v)) || "";
  });
  return { header, lines, map };
}
function date(t: string, style: string) {
  if (/^\d{4}-\d\d-\d\d$/.test(t)) return day.parse(t);
  let [a, b, y] = t.split("/");
  if (
    !["us", "eu"].includes(style) ||
    !a ||
    !b ||
    !y ||
    t.split("/").length !== 3
  )
    throw Error();
  return day.parse(
    [
      y,
      ...(style === "us" ? [a, b] : [b, a]).map((s) => s.padStart(2, "0")),
    ].join("-"),
  );
}
export function classify(desc: string, negative: boolean) {
  if (
    /refund|return|reversal|adjustment|chargeback|payment|cash back|cashback/i.test(
      desc,
    )
  )
    return "review";
  if (!negative && /^annual (membership )?fee$/i.test(desc)) return "fee";
  return "review";
}
export function match(
  a: Account,
  desc: string,
  date: string,
  amount: number,
  inflow: boolean,
  events: Entry[],
) {
  if (
    !inflow ||
    !/\b(statement credit|benefit credit)\b/i.test(desc) ||
    /refund|return|adjustment|reversal|payment/i.test(desc)
  )
    return;
  const matches = events.filter((e) => {
    const r = a.rules.find((r) => r.id === e.rule);
    return (
      r &&
      isCash(r) &&
      e.account === a.id &&
      e.type === "purchase" &&
      e.eligible &&
      r.days &&
      e.date <= date &&
      plus(e.date, r.days) >= date &&
      amount <= Math.min(e.amount, r.cap) &&
      desc.toLowerCase().includes(r.title.toLowerCase()) &&
      e.group
    );
  });
  return matches.length === 1 ? matches[0] : undefined;
}
export function parseRows(
  s: string,
  a: Account,
  events: Entry[],
  m?: Mapping,
  sign = "typed",
  style = "iso",
) {
  const { header, lines, map } = rows(s);
  m = m || map;
  if (!m.date || (!m.amount && !(m.debit && m.credit)) || !lines.length)
    throw Error("Map date and amount or debit and credit columns.");
  if (
    (m.amount && (m.debit || m.credit)) ||
    new Set(Object.values(m).filter(Boolean)).size !==
      Object.values(m).filter(Boolean).length
  )
    throw Error("Choose unique columns and one amount format.");
  let out: Entry[] = [],
    duplicates = 0;
  const seen = new Map(events.map((e) => [e.id, e])),
    occ = new Map<string, number>();
  for (const [i, l] of lines.entries()) {
    const val = (k: (typeof fields)[number]) =>
      l[header.indexOf(m![k] || "")]?.trim() || "";
    try {
      if (val("currency") && !/^USD$/i.test(val("currency"))) throw Error();
      const when = date(val("date"), style);
      if (!m.amount && !!val("debit") === !!val("credit")) throw Error();
      let raw = val("amount") || val("debit") || val("credit"),
        neg = /^-|^\(.*\)$/.test(raw);
      const amount = cents(
        neg ? (raw.startsWith("(") ? raw.slice(1, -1) : raw.slice(1)) : raw,
      );
      const desc = val("description"),
        inflow =
          !!val("credit") || (!!m.amount && (sign === "negative" ? !neg : neg));
      const typed = val("type").toLowerCase() as Entry["type"];
      if (!typed && sign === "typed" && m.amount) throw Error();
      const ref = val("id");

      const signature = JSON.stringify([
        a.id,
        ref || [
          when,
          amount,
          neg,
          inflow,
          desc,
          typed,
          val("rule"),
          val("holder"),
          val("group"),
        ],
      ]);
      let hash = 0,
        h = 13;
      for (let j = 0; j < signature.length; j++) {
        hash = (Math.imul(31, hash) + signature.charCodeAt(j)) >>> 0;
        h = (Math.imul(h, 65599) ^ signature.charCodeAt(j)) >>> 0;
      }
      const base = "x" + hash.toString(36) + "_" + h.toString(36);
      const count = (occ.get(base) || 0) + 1;
      occ.set(base, count);
      const id = base + "_" + (ref ? 1 : count);
      if (seen.has(id)) {
        const old = seen.get(id);
        if (
          !old ||
          old.account !== a.id ||
          old.amount !== amount ||
          old.date !== when
        )
          throw Error();
        duplicates++;
        continue;
      }

      const rule = a.rules.find(
        (r) =>
          r.id === val("rule") ||
          r.title.toLowerCase() === val("rule").toLowerCase(),
      );
      const hint =
        typed || events.length * lines.length > 2000000
          ? undefined
          : match(a, desc, when, amount, inflow, events);
      let type = types.includes(typed) ? typed : classify(desc, inflow);
      if (
        type === "credit" &&
        /refund|reversal|payment|adjustment|chargeback/i.test(desc)
      )
        type = "review";
      if (!["fee", "fee refund"].includes(type) && (!rule || !val("group")))
        type = "review";
      let holder = val("holder") || hint?.holder || a.holders[0];
      if (!a.holders.includes(holder)) throw Error();
      out.push(
        entry.parse({
          id,
          row: i + 2,
          direction: inflow ? "in" : "out",
          date: when,
          amount,
          type,
          account: a.id,
          holder,
          source: "statement",
          rule: rule?.id || hint?.rule,
          group: val("group") || hint?.group || undefined,
          eligible: val("eligible") === "yes",
          baseline: val("planned") ? cents(val("planned")) : undefined,
        }),
      );
      seen.set(id, out.at(-1)!);
    } catch {
      throw Error(
        "Check date, USD amount, ID, choice of signs or aliases on data row " +
          (i + 1) +
          ". No changes made.",
      );
    }
  }
  return { out, duplicates };
}
export function demo() {
  const w = schema.parse(sample);
  w.events = parseRows(csv, w.accounts[0], []).out;
  return w;
}
export function encode(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
export const html = (c: Case) =>
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Benefit follow-up</title><body style="font:16px system-ui;margin:6%;max-width:700px"><h1>Credit review</h1><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:14px system-ui">' +
  encode(packet(c)) +
  "</pre></body></html>";
export const summary = (cases: Case[]) =>
  Papa.unparse(
    [
      [
        "Date",
        "Benefit",
        "Status",
        "Estimated eligibility cents",
        "Net credits cents",
        "Savings cents",
        "Check cents",
      ],
      ...cases.map((c) => [
        c.date,
        c.r.url ? c.r.title : "Private benefit",
        c.status,
        c.expected,
        c.net,
        c.saved ?? "",
        c.check,
      ]),
    ],
    { escapeFormulae: true },
  );
export function ics(id: string, d: string, kind = "Review benefit") {
  const date = day.parse(d).replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DepthFirst//Cards//EN",
    "BEGIN:VEVENT",
    "UID:" + id.replace(/[^\w-]/g, "").slice(-38) + date + "@depthfirst.dev",
    "DTSTAMP:" +
      new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
      "Z",
    "DTSTART;VALUE=DATE:" + date,
    "DTEND;VALUE=DATE:" + plus(d, 1).replaceAll("-", ""),
    "SUMMARY:" + kind.replace(/[\r\n;,\\]/g, " ").slice(0, 45),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
