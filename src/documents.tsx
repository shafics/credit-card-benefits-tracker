import React, { useRef, useState } from "react";
import {
  FileScan,
  LockKeyhole,
  ChevronRight,
  Download,
  RotateCcw,
} from "lucide-react";
import { type Wallet, day, type Entry, usd, schema } from "./engine";
import { type Focus } from "./whatif";
import { save, id } from "./forms";
import {
  decimal,
  docDeltas,
  docKinds,
  type DocKind,
  type DocLine,
  incomingRole,
  type ParsedDocument,
  rowKinds,
  safeAmount,
  scanDocument,
  simplePdfText,
} from "./extract";
import "./documents.css";

const examples: Record<DocKind, string> = {
  Receipt: "2026-11-12\nBooks $37.00\nTax $3.00\nTotal $40.00",
  Statement:
    "Expected credit $25.00\n2026-11-02 Streaming $25.00\n2026-11-10 Statement credit -$15.00",
  "Hotel bill":
    "Property allowance $100.00\n2026-11-02 Restaurant $80.00\n2026-11-03 Property credit -$60.00\n2026-11-03 Breakfast $42.00\n2026-11-03 Breakfast credit -$42.00",
};
async function readLocal(file: File) {
  if (file.size > 5000000) throw Error("Choose a document under 5 MB.");
  if (/\.pdf$/i.test(file.name)) {
    const text = simplePdfText(new Uint8Array(await file.arrayBuffer()));
    if (!text.trim())
      throw Error(
        "No supported PDF text. Paste selected lines, or try the offline helper.",
      );
    return text;
  }
  if (/\.(jpg|jpeg|png|webp)$/i.test(file.name)) {
    const Detector = (
      window as unknown as {
        TextDetector?: new () => {
          detect: (i: ImageBitmap) => Promise<{ rawValue: string }[]>;
        };
      }
    ).TextDetector;
    if (!Detector)
      throw Error(
        "Image reading is unavailable in this browser. Paste recognized text or use the offline helper below.",
      );
    const bitmap = await createImageBitmap(file);
    try {
      if (bitmap.width * bitmap.height > 16000000)
        throw Error("Choose a smaller image.");
      const results = await new Detector().detect(bitmap);
      return results.map((r) => r.rawValue).join("\n");
    } finally {
      bitmap.close();
    }
  }
  if (!/\.(txt|csv)$/i.test(file.name))
    throw Error("Choose TXT, CSV, a text PDF or a supported image.");
  return file.text();
}
function errorText(e: unknown) {
  return e instanceof Error && e.constructor === Error && e.message.length < 170
    ? e.message
    : "Could not read this file. Paste the lines you want to check.";
}
type Props = {
  w: Wallet;
  commit: (w: Wallet, text: string) => void;
  go: (i: number) => void;
  add: () => void;
  launch: (f: Focus) => void;
};
function documentEventIndex(events: Entry[], account?: string) {
  return new Set(
    events
      .filter((e) => e.account === account)
      .map((e) => e.date + "|" + e.amount),
  );
}
export function Documents({ w, commit, add, go, launch }: Props) {
  const [mode, modeSet] = useState<DocKind>("Receipt");
  const [text, setText] = useState("");
  const [draft, update] = useState<ParsedDocument>();
  const [example, exampleSet] = useState(false);
  const [err, fail] = useState("");
  const [busy, wait] = useState(false);
  const [target, choose] = useState("");
  const [holder, pick] = useState("");
  const [confirmed, confirm] = useState(false);
  const [manual, setManual] = useState(false);
  const seq = useRef(0);
  const detected = () =>
    text
      .trim()
      .split(/\r?\n/)[0]
      ?.match(/^(?:[^\n]*,)?(?:amount|debit|credit)(?:,|$)/i);
  function reset() {
    seq.current++;
    update(undefined);
    fail("");
    setText("");
    confirm(false);
    exampleSet(false);
    wait(false);
    setManual(false);
  }
  function parse(value: string, csv: boolean, demo = false) {
    try {
      update(scanDocument(value, mode, csv));
      exampleSet(demo);
      setText("");
      fail("");
      confirm(false);
      setManual(false);
    } catch (e) {
      fail(errorText(e));
    }
  }
  async function fileSelected(file: File) {
    const id = ++seq.current;
    wait(true);
    fail("");
    try {
      const source = await readLocal(file);
      if (id === seq.current) parse(source, /\.csv$/i.test(file.name));
    } catch (e) {
      if (id === seq.current) fail(errorText(e));
    } finally {
      if (id === seq.current) wait(false);
    }
  }
  const note = err && (
    <p role="alert" className="notice">
      {err}
    </p>
  );
  if (!draft)
    return (
      <div className="cgdocs section">
        <div className="eyebrow">Documents · USD</div>
        <h2>Check a bill before you file it away</h2>
        <div className="doclayout">
          <section className="panel">
            <h3>Read a document</h3>
            <label>
              Document type
              <select
                disabled={busy}
                value={mode}
                onChange={(e) => {
                  modeSet(e.target.value as DocKind);
                  fail("");
                }}
              >
                {docKinds.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="docdrop">
              <span>
                <FileScan /> Choose a local document
              </span>
              <input
                type="file"
                aria-label="Choose a local document"
                accept=".txt,.csv,.pdf,.png,.jpg,.jpeg,.webp"
                disabled={busy}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (f) void fileSelected(f);
                }}
              />
              <small>
                TXT, CSV or simple text PDF · 5 MB max. Image support depends on
                your browser.
              </small>
            </label>
            <label>
              Or paste selected lines
              <textarea
                spellCheck={false}
                autoComplete="off"
                aria-label="Paste selected lines"
                placeholder={examples[mode]}
                value={text}
                maxLength={300001}
                rows={5}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {note}
            <div className="line">
              {busy ? (
                <button onClick={reset}>Cancel reading</button>
              ) : (
                <>
                  <button
                    className="primary"
                    disabled={!text.trim()}
                    onClick={() => parse(text, !!detected())}
                  >
                    Analyze text <ChevronRight />
                  </button>
                  <button onClick={() => parse(examples[mode], false, true)}>
                    Try a {mode.toLowerCase()} example
                  </button>
                </>
              )}
            </div>
          </section>
          <aside className="panel">
            <div className="eyebrow">
              <LockKeyhole /> Private review
            </div>
            <h3>Only share the lines you need</h3>
            <p>
              Remove names, addresses, card numbers and other identifiers first.
              CardGuard reads files here without uploading them. Your review
              clears when you leave this page.
            </p>
            <p>
              Use one amount per line, with the date in YYYY-MM-DD or MM/DD/YYYY
              format and the dollar amount last. Use a single receipt, hotel
              bill or group of related charges. Keep bank credits separate from
              hotel adjustments.
            </p>
            <p>
              For statements, include only one offer or benefit at a time. CSV
              columns can include Date, Description, Amount or separate Debit
              and Credit. Verify the sign and date on each row.
            </p>
            <details>
              <summary>Scans, photos and complex PDFs</summary>
              <p>
                For an image, use your device’s text recognition and paste the
                result, or try the browser’s built-in reader if available. For a
                PDF with custom fonts, paste the selected lines.
              </p>
              <p>
                For offline extraction, run{" "}
                <code>node scripts/documents.mjs your-file.pdf</code> in the
                offline download with pdftotext installed. Use a PNG or JPG with
                Tesseract for scans. Review the output privately.
              </p>
            </details>
          </aside>
        </div>
      </div>
    );
  const d = draft,
    t = docDeltas(d),
    hotel = d.mode === "Hotel bill",
    statement = d.mode === "Statement";
  const account = w.accounts.find((a) => a.id === target) || w.accounts[0];
  const person =
    account?.holders.find((n) => n === holder) || account?.holders[0];
  const selected = d.items.filter((x) => x.selected);
  const capOK = !(
    (d.cap && safeAmount(d.cap) === undefined) ||
    (d.expected && safeAmount(d.expected) === undefined)
  );
  const amountOK = d.items.every(
    (row) => row.role === "Ignore" || !!safeAmount(row.amount),
  );
  const missingDates = selected.some(
    (x) => !day.safeParse(x.date).success || x.date > w.asOf,
  );
  const existing = documentEventIndex(w.events, account?.id);
  const duplicates = selected.some((x) =>
    existing.has(x.date + "|" + safeAmount(x.amount)),
  );
  const eligible =
    selected.length &&
    !missingDates &&
    amountOK &&
    !duplicates &&
    confirmed &&
    account &&
    person;
  function revise(next: ParsedDocument) {
    update(next);
    confirm(false);
    fail("");
  }
  function edit(i: number, fields: Partial<DocLine>) {
    revise({
      ...d,
      items: d.items.map((x, j) => (j !== i ? x : { ...x, ...fields })),
    });
    if (fields.amount !== undefined || fields.date !== undefined)
      setManual(true);
  }
  function post() {
    if (!eligible || !account || !person || example || w.demo || hotel) return;
    const events: Entry[] = selected.map((x) => ({
      id: id(),
      date: x.date,
      account: account.id,
      holder: person,
      amount: safeAmount(x.amount)!,
      row: x.line,
      type: "review",
      direction: incomingRole(x.role) ? "in" : "out",
      source: statement && !manual ? "statement" : "manual",
    }));
    const next = { ...w, events: [...w.events, ...events] };
    if (!schema.safeParse(next).success) {
      fail("Check the dates and account, or split the upload.");
      return;
    }
    commit(next, "Document rows added for review");
    go(2);
  }
  function exportReport() {
    const report = {
      format: "CardGuard document review 1",
      currency: "USD",
      example,
      kind: d.mode,
      skipped: d.skipped,
      amountsInCents: t,
      capCents: safeAmount(d.cap),
      expectedCents: safeAmount(d.expected),
      rows: d.items
        .filter((x) => x.role !== "Ignore")
        .map((x) => ({
          line: x.line,
          role: x.role,
          amountCents: safeAmount(x.amount),
        })),
      note: "Review estimates only. No credits confirmed by this export.",
    };
    save(JSON.stringify(report, null, 2), "cardguard-document.json");
  }
  const actionText = hotel ? "Review hotel bill" : "Trace credit";
  const limited = !!t.unresolved || !amountOK || !capOK;
  const summary = hotel ? t.hotelGap : t.issuerGap;
  return (
    <div className="cgdocs section">
      <div className="between">
        <div>
          <div className="eyebrow">
            {example ? "Fictional example" : "Private review"} · {mode}
          </div>
          <h2>Review extracted amounts</h2>
        </div>
        <button onClick={reset}>
          <RotateCcw /> Clear document
        </button>
      </div>
      <div className="doclayout">
        <section className="panel">
          <h3>Check the source lines</h3>
          <p>
            Compare these suggestions with your document. {d.items.length}{" "}
            amounts found · {d.skipped} other lines skipped. Check for missed
            items, duplicates and reversed signs. Line numbers refer to
            extracted text.
          </p>
          {mode === "Receipt" && (
            <p>
              A receipt total replaces individual rows when found. If you see
              only items, check for missing tax or fees.
            </p>
          )}
          {hotel && (
            <p>
              Mark eligible charges as Property spend only if your benefits
              letter covers them. Breakfast has its own allowance.
            </p>
          )}
          <div className="docrows">
            {d.items.map((x, i) => (
              <div className="docrow" key={x.line}>
                <div className="between">
                  <b>Line {x.line}</b>
                  {account && !hotel && !example && !w.demo && (
                    <label className="check">
                      <input
                        aria-label={"Select line " + x.line}
                        type="checkbox"
                        disabled={["Review", "Ignore"].includes(x.role)}
                        checked={x.selected}
                        onChange={(e) =>
                          edit(i, { selected: e.target.checked })
                        }
                      />
                      Import
                    </label>
                  )}
                </div>
                <label>
                  Category
                  <select
                    aria-label={"Category for line " + x.line}
                    value={x.role}
                    onChange={(e) =>
                      edit(i, {
                        role: e.target.value as DocLine["role"],
                        selected: false,
                      })
                    }
                  >
                    {rowKinds.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <div className="docpair">
                  <label>
                    Date
                    <input
                      aria-label={"Date for line " + x.line}
                      type="date"
                      value={x.date}
                      onChange={(e) => edit(i, { date: e.target.value })}
                    />
                  </label>
                  <label>
                    Amount ($)
                    <input
                      aria-label={"Amount for line " + x.line}
                      value={x.amount}
                      inputMode="decimal"
                      maxLength={15}
                      aria-invalid={
                        x.role !== "Ignore" && !safeAmount(x.amount)
                      }
                      onChange={(e) => edit(i, { amount: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <button
            className="link"
            onClick={() => {
              revise({
                ...d,
                items: [
                  ...d.items,
                  {
                    line: d.items.at(-1)!.line + 1,
                    date: "",
                    role: "Review",
                    amount: "",
                    selected: false,
                  },
                ],
              });
              setManual(true);
            }}
            disabled={d.items.length >= 250}
          >
            + Add a missed line
          </button>
        </section>
        <div>
          <section className="panel">
            <div className="eyebrow">Review estimate</div>
            <div className="docamount" aria-live="polite">
              {amountOK ? usd(t.net) : "Check amounts"}
            </div>
            <p>
              Net of classified rows. Excludes unrelated payments and unresolved
              items.
            </p>
            {[
              ["Charges", t.charges],
              ["Issuer credits after reversals", t.issuer],
              ["Merchant refunds", t.refunds],
              ...(hotel
                ? [
                    ["Property spend", t.property],
                    ["Property credit applied", t.applied],
                    ["Breakfast spend", t.meals],
                    ["Breakfast credit", t.mealCredit],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k} className="docmetric">
                <span>{k}</span>
                <b>{usd(Number(v))}</b>
              </div>
            ))}
            {!hotel && (
              <label>
                Expected issuer credit ($)
                <input
                  value={d.expected}
                  inputMode="decimal"
                  placeholder="Optional"
                  maxLength={15}
                  onChange={(e) => revise({ ...d, expected: e.target.value })}
                />
              </label>
            )}
            {hotel && (
              <label>
                Property allowance ($)
                <input
                  value={d.cap}
                  inputMode="decimal"
                  placeholder="Check the benefits letter"
                  maxLength={15}
                  onChange={(e) => revise({ ...d, cap: e.target.value })}
                />
              </label>
            )}
            {!capOK && (
              <p role="alert">
                Enter a nonnegative amount with up to two decimal places.
              </p>
            )}
            {t.unresolved > 0 && (
              <p className="notice">
                {t.unresolved} unresolved. Choose a category and positive amount
                for each line or select Ignore.
              </p>
            )}
            {t.refunds > 0 && (
              <p className="notice">
                Check which purchase was refunded and recalculate eligibility
                before comparing credits.
              </p>
            )}
            {!limited && summary !== undefined && (
              <div className="docgap" role="status">
                <b>{usd(summary)} to verify</b>
                <br />
                {hotel
                  ? "Limited to property spend and the allowance. Check breakfast separately."
                  : "Compare only related issuer credits. Check enrollment, refunds, posting dates and coverage first."}
              </div>
            )}
            <div className="line section">
              {d.mode === "Receipt" && (
                <button
                  className="primary"
                  disabled={limited || !t.charges}
                  onClick={() =>
                    launch({
                      key: "price",
                      values: {
                        price: decimal(t.charges),
                        now: "",
                        received: decimal(t.refunds),
                        cap: "",
                        deductible: "",
                        same: "Unknown",
                        eligible: "Unknown",
                        end: "",
                        today: w.asOf,
                      },
                    })
                  }
                >
                  Check a price drop
                  <ChevronRight />
                </button>
              )}
              {hotel && (
                <button
                  className="primary"
                  disabled={limited}
                  onClick={() =>
                    launch({
                      key: "folio",
                      values: {
                        cap: d.cap,
                        eligible: t.refunds ? "" : decimal(t.property),
                        used: decimal(t.applied),
                        meal: decimal(t.mealCredit),
                        breakfast: t.meals ? "" : "0",
                        daily: t.meals ? "" : "0",
                        days: t.meals ? "" : "0",
                        guests: "",
                        included: "",
                        bill: "Preliminary",
                      },
                    })
                  }
                >
                  {actionText}
                  <ChevronRight />
                </button>
              )}
              {statement && (
                <button
                  className="primary"
                  disabled={limited}
                  onClick={() => {
                    const buys = d.items.filter((x) => x.role === "Purchase");
                    launch({
                      key: "missing",
                      values: {
                        charge: t.refunds ? "" : buys[0]?.amount || "",
                        second: buys.length > 2 ? "" : buys[1]?.amount || "0",
                        min: "",
                        expected: d.expected,
                        paid: t.issuer < 0 ? "" : decimal(t.issuer),
                        kind: "Combined spend",
                        verified: "Unknown",
                        coverage: "Unknown",
                        link: "Unknown",
                        start: buys[0]?.date || "",
                        days: "",
                        today: w.asOf,
                      },
                    });
                  }}
                >
                  {actionText}
                  <ChevronRight />
                </button>
              )}
              <button disabled={!amountOK || !capOK} onClick={exportReport}>
                <Download /> Export summary
              </button>
            </div>
            <small>
              Export includes categories, amounts and line numbers. Opening a
              calculator clears this review. Check any fields left blank.
            </small>
          </section>
          {!hotel && !example && !w.demo && (
            <section className="panel section">
              <h3>Add to Activity</h3>
              {account ? (
                <>
                  <p>
                    Select the lines to review. Only the amounts, directions,
                    dates, source and line numbers are added to the chosen
                    wallet. Nothing is counted until you classify it in
                    Activity.
                  </p>
                  <label>
                    Destination card
                    <select
                      value={account.id}
                      onChange={(e) => {
                        choose(e.target.value);
                        pick("");
                        confirm(false);
                      }}
                    >
                      {w.accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.alias}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cardholder
                    <select
                      value={person}
                      onChange={(e) => {
                        pick(e.target.value);
                        confirm(false);
                      }}
                    >
                      {account.holders.map((h) => (
                        <option key={h}>{h}</option>
                      ))}
                    </select>
                  </label>
                  {duplicates && (
                    <p className="notice">
                      Same date and amount already in Activity. Deselect that
                      line and review the existing record. Enter a distinct
                      purchase manually.
                    </p>
                  )}
                  {missingDates && (
                    <p className="notice">
                      Complete the dates through {w.asOf} on selected lines.
                    </p>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => confirm(e.target.checked)}
                    />
                    I checked dates, amounts and possible duplicates.
                  </label>
                  {note}
                  <button
                    className="primary"
                    disabled={!eligible}
                    onClick={post}
                  >
                    Add {selected.length} for review
                  </button>
                </>
              ) : (
                <button onClick={add}>Add a card first</button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
