import { unzlibSync } from "fflate";
import { cents, day } from "./engine";
import { rows } from "./io";

export const docKinds = ["Receipt", "Statement", "Hotel bill"] as const;
export type DocKind = (typeof docKinds)[number];
export const rowKinds = [
  "Purchase",
  "Property spend",
  "Breakfast",
  "Other cost",
  "Issuer credit",
  "Property credit",
  "Breakfast credit",
  "Merchant refund",
  "Credit reversal",
  "Review",
  "Ignore",
] as const;
type Role = (typeof rowKinds)[number];
export type DocLine = {
  line: number;
  date: string;
  amount: string;
  role: Role;
  selected: boolean;
};
export type ParsedDocument = {
  items: DocLine[];
  skipped: number;
  cap: string;
  expected: string;
  mode: DocKind;
};
export const decimal = (n: number) => (n / 100).toFixed(2);
export function safeAmount(s: string) {
  try {
    return cents(s);
  } catch {
    return undefined;
  }
}
function usDay(v: string) {
  const m = v.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b/)?.[0];
  if (!m) return "";
  const parts = m.split("/");
  const d =
    parts.length === 3
      ? [parts[2], parts[0].padStart(2, "0"), parts[1].padStart(2, "0")].join(
          "-",
        )
      : m;
  return day.safeParse(d).success ? d : "";
}
function label(s: string, mode: DocKind, incoming: boolean): Role {
  if (
    /\b(?:balance|payment|subtotal|sub total|minimum due|change due|cash tendered|pending|total credit limit|statement total|available credit|deposit)\b/i.test(
      s,
    )
  )
    return "Ignore";
  if (
    /\b(?:clawback|credit reversed|credit reversal|reversal of credit)\b/i.test(
      s,
    )
  )
    return "Credit reversal";
  if (/\b(?:refund|refunded|return)\b/i.test(s)) return "Merchant refund";
  if (
    /\b(?:issuer|statement|amex offer|card benefit|cardholder)[ -]+credit\b/i.test(
      s,
    )
  )
    return "Issuer credit";
  if (/\b(?:credit|allowance applied|rebate|discount)\b/i.test(s) || incoming) {
    if (mode === "Hotel bill" && /breakfast|morning meal/i.test(s))
      return "Breakfast credit";
    if (
      mode === "Hotel bill" &&
      /property|experience|spa|resort|dining|hotel|food & beverage|fhr|amenity/i.test(
        s,
      )
    )
      return "Property credit";
    return "Review";
  }
  if (mode === "Hotel bill") {
    if (
      /tax|gratuit(?:y|ies)|tips?\b|\bfee\b|room rate|nightly rate|lodging|parking/i.test(
        s,
      )
    )
      return "Other cost";
    if (/breakfast|morning meal/i.test(s)) return "Breakfast";
    if (
      /restaurant|lunch|dinner|dining|spa\b|food & beverage|room service|eligible property/i.test(
        s,
      )
    )
      return "Property spend";
    return "Review";
  }
  if (
    /fee\b|interest|adjustment|ach\b|transfer|points?|authorization|card ending|reference|card number|confirmation number/i.test(
      s,
    )
  )
    return "Review";
  return "Purchase";
}
const foreign =
  /[$]?(?:\b(?:eur|gbp|cad|aud|inr|mxn|jpy|cny|chf|nzd)\b|[€£¥₹])/i;
const rawAmount =
  /(?:^|\s|:)([-−(]?\s*\$?\s*[-−]?(?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{2})?\s*\)?(?:\s*(?:CR|USD|-))?)$/i;

export function scanDocument(
  input: string,
  mode: DocKind,
  csv = false,
): ParsedDocument {
  if (input.length > 300000 || input.includes("\u0000"))
    throw Error(
      "Choose shorter plain text or split the document into sections.",
    );
  const items: DocLine[] = [];
  let skipped = 0,
    cap = "",
    expected = "",
    date = "",
    total: DocLine | undefined;
  function read(
    n: number,
    body: string,
    raw: string,
    when: string,
    credit = false,
  ) {
    const value = raw.trim();
    const amount = /\d\s+\d|\d[−-]\d/.test(value)
      ? undefined
      : safeAmount(value.replace(/[$()\s−-]|CR|USD/gi, ""));
    if (amount === undefined || !/^[\s$(\d.−,)-]+(?:CR|USD)?$/i.test(value)) {
      skipped++;
      return;
    }
    const incoming = credit || /[−(-]|cr\s*$/i.test(value);
    if (
      /\b(?:property allowance|eligible property cap|property credit limit|property credit allowance)\b/i.test(
        body,
      )
    ) {
      cap = decimal(amount);
      return;
    }
    if (/\b(?:expected (?:statement )?credit|promised credit)\b/i.test(body)) {
      expected = decimal(amount);
      return;
    }
    if (!amount) {
      skipped++;
      return;
    }
    const role = label(body, mode, incoming);
    const row: DocLine = {
      line: n,
      date: when,
      amount: decimal(amount),
      role,
      selected: false,
    };
    if (
      mode === "Receipt" &&
      /^(?:order\s+|grand\s+)?(?:total(?: paid| due)?|amount paid|paid total)\b/i.test(
        body.trim(),
      ) &&
      !incoming
    ) {
      if (total)
        throw Error(
          "Multiple receipt totals found. Paste one receipt and keep only its final total.",
        );
      total = { ...row, role: "Purchase" };
      return;
    }
    if (role === "Ignore" || /^(?:grand )?total\b/i.test(body.trim())) {
      skipped++;
      return;
    }
    if (items.length >= 250)
      throw Error(
        "Review up to 250 amounts at a time. Split larger files or use Activity → Import statement.",
      );
    items.push(row);
  }
  if (csv) {
    const { map, header, lines } = rows(input);
    if (!map.amount && !map.debit && !map.credit)
      throw Error(
        "Use CSV columns Date, Description and Amount, or Debit and Credit.",
      );
    lines.forEach((values, i) => {
      const get = (key: keyof typeof map) =>
        (values[header.indexOf(map[key] || "")] || "").trim();
      if (get("currency") && get("currency").toUpperCase() !== "USD")
        throw Error(
          "Remove foreign currency lines first. This check supports USD only.",
        );
      const raw = [get("amount"), get("credit"), get("debit")].filter(
        (x) => x && Number(x) !== 0,
      );
      if (raw.length !== 1) {
        skipped++;
        return;
      }
      const body = get("description") + " " + get("type");
      if (foreign.test(body) || foreign.test(raw[0]))
        throw Error(
          "Remove foreign currency lines first. This check supports USD only.",
        );
      read(
        i + 2,
        body,
        raw[0],
        usDay(get("date")),
        !!get("credit") && raw[0] === get("credit"),
      );
    });
  } else {
    const lines = input.split(/\r\n?|\n/);
    if (lines.length > 6000)
      throw Error("Split the document into fewer than 6,000 lines.");
    for (const [i, line] of lines.entries()) {
      const s = line.trim().replace(/\s+/g, " ");
      if (!s) continue;
      if (s.length > 1000) {
        skipped++;
        continue;
      }
      if (foreign.test(s))
        throw Error(
          "Remove foreign currency lines first. This check supports USD only.",
        );
      const d = usDay(s);
      if (d && !date && mode === "Receipt") date = d;
      // Find a trailing US amount only. Do not mistake an identifier or a date for a purchase.
      const m = s.match(rawAmount);
      if (!m || !/[.$]/.test(m[1]) || /\d[\s-]?(?:\d[\s-]?){8,}/.test(m[1])) {
        skipped++;
        continue;
      }
      const prefix = s.slice(0, m.index).trim();
      if (!/[a-z]/i.test(prefix)) {
        skipped++;
        continue;
      }
      read(i + 1, prefix, m[1], d || date);
    }
  }
  if (total) {
    // A receipt total already includes its line items and any checkout discounts.
    skipped += items.length;
    items.splice(0, items.length, total);
  }
  if (!items.length)
    throw Error(
      "No supported amounts found. Paste one charge per line, ending in a USD amount such as $23.75.",
    );
  return { items, skipped, cap, expected, mode };
}
export function documentTotals(items: DocLine[]) {
  let charges = 0,
    issuer = 0,
    refunds = 0,
    property = 0,
    applied = 0,
    meals = 0,
    mealCredit = 0,
    unresolved = 0;
  for (const row of items) {
    if (row.role === "Ignore") continue;
    const n = safeAmount(row.amount);
    if (n === undefined || !n || row.role === "Review") {
      unresolved++;
      continue;
    }
    switch (row.role) {
      case "Purchase":
      case "Other cost":
        charges += n;
        break;
      case "Property spend":
        property += n;
        charges += n;
        break;
      case "Breakfast":
        meals += n;
        charges += n;
        break;
      case "Issuer credit":
        issuer += n;
        break;
      case "Credit reversal":
        issuer -= n;
        break;
      case "Merchant refund":
        refunds += n;
        break;
      case "Property credit":
        applied += n;
        break;
      case "Breakfast credit":
        mealCredit += n;
        break;
    }
  }
  return {
    charges,
    issuer,
    refunds,
    property,
    applied,
    meals,
    mealCredit,
    unresolved,
    net: charges - issuer - applied - mealCredit - refunds,
  };
}
export const incomingRole = (r: Role) =>
  [
    "Issuer credit",
    "Property credit",
    "Breakfast credit",
    "Merchant refund",
  ].includes(r);
export function docDeltas(d: ParsedDocument) {
  const t = documentTotals(d.items);
  const cap = safeAmount(d.cap),
    expected = safeAmount(d.expected);
  return {
    ...t,
    hotelGap:
      cap !== undefined && !t.unresolved && !t.refunds
        ? Math.max(0, Math.min(t.property, cap) - t.applied)
        : undefined,
    issuerGap:
      expected !== undefined && t.issuer >= 0 && !t.unresolved && !t.refunds
        ? Math.max(0, expected - t.issuer)
        : undefined,
  };
}

// PDF ASCII85 is often wrapped around a compressed text stream.
function unwrap85(stream: string) {
  const chars = stream.replace(/\s/g, "").replace(/^<~/, "");
  if (!chars.endsWith("~>")) throw Error();
  const decoded = new Uint8Array(Math.min(4000000, chars.length * 4));
  let n = 0,
    count = 0,
    word = 0;
  function flush(bytes: number) {
    if (word > 4294967295 || n + bytes > decoded.length) throw Error();
    for (let i = 0; i < bytes; i++)
      decoded[n++] = (word >>> (24 - 8 * i)) & 255;
    count = word = 0;
  }
  for (const ch of chars.slice(0, -2)) {
    if (ch === "z" && !count) {
      flush(4);
      continue;
    }
    const x = ch.charCodeAt(0) - 33;
    if (x < 0 || x > 84) throw Error();
    word = word * 85 + x;
    if (++count === 5) flush(4);
  }
  if (count === 1) throw Error();
  if (count > 1) {
    for (let i = count; i < 5; i++) word = word * 85 + 84;
    flush(count - 1);
  }
  return decoded.subarray(0, n);
}

// Limited PDF text extraction. Never load paths, fonts, scripts, images or attachments.
export function simplePdfText(data: Uint8Array) {
  if (data.length > 5000000) throw Error("Use a PDF under 5 MB.");
  const decode = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
  const raw = decode(data);
  if (!raw.startsWith("%PDF-") || /\/Encrypt\b/.test(raw))
    throw Error("Use a readable, unlocked PDF or paste selected text.");
  let text = "",
    offset = 0,
    streams = 0,
    remaining = 4000000;
  const tag = /(?:^|[\s>])stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(raw))) {
    if (++streams > 250)
      throw Error("Too many PDF streams. Paste one page at a time.");
    const start = tag.lastIndex,
      end = raw.indexOf("endstream", start);
    if (end < 0) break;
    const header = raw
      .slice(Math.max(offset, start - 500), start)
      .split("endobj")
      .at(-1)!;
    offset = tag.lastIndex = end + 9;
    if (/\/Image\b|\/FontFile/.test(header)) continue;
    let stream = raw.slice(start, end);
    if (/\/Filter\b/.test(header)) {
      const armored =
        /\/Filter\s*\[\s*\/ASCII85Decode\s*\/FlateDecode\s*\]/.test(header);
      if (!armored && !/\/Filter\s*\/?(?:\[\s*\/)?FlateDecode\b/.test(header))
        continue;
      const n = Number(
        header.match(/\/Length\s+(\d+)\s*(?!\d|\s*\d+\s+R)/)?.[1] ||
          stream.replace(/\r?\n$/, "").length,
      );
      if (!n || n > end - start || n > 1000000) continue;
      try {
        const inflated = unzlibSync(
          armored ? unwrap85(stream) : data.subarray(start, start + n),
          {
            out: new Uint8Array(Math.min(remaining + 1, 750001)),
          },
        );
        if (inflated.length > 750000 || inflated.length > remaining)
          throw Error();
        stream = decode(inflated);
      } catch {
        throw Error(
          "Unsupported PDF compression. Paste the text or use the offline helper.",
        );
      }
    }
    if (stream.length > remaining)
      throw Error("This PDF is complex. Paste selected text.");
    remaining -= stream.length;
    if (!/\bBT\b/.test(stream)) continue;
    const chunks = stream.split(/\bBT\b/);
    if (chunks.length > 5000) throw Error("Paste selected PDF lines instead.");
    for (const body of chunks.slice(1)) {
      const endText = body.search(/\bET\b/);
      if (endText < 0) continue;
      const parts =
        body
          .slice(0, endText)
          .match(/\((?:\\[\s\S]|[^\\()])*\)|\b(?:Td|TD|Tm)\b|T\*/g) || [];
      for (const part of parts) {
        if (!part.startsWith("(")) {
          text += "\n";
          continue;
        }
        text +=
          part
            .slice(1, -1)
            .replace(/\\([0-7]{1,3}|.)/g, (_, s: string) =>
              /^[0-7]/.test(s)
                ? String.fromCharCode(parseInt(s, 8))
                : s === "n"
                  ? "\n"
                  : s,
            ) + " ";
      }
      text += "\n";
      if (text.length > 300000) throw Error("Paste selected PDF text instead.");
    }
  }
  return text;
}
