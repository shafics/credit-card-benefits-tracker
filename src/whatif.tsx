import { Shortcuts, type Tab } from "./connect";
import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  CalendarPlus,
  Download,
  ShieldCheck,
  FileUp,
  Search,
  ReceiptText,
  Undo2,
  BookOpen,
  Users,
  Percent,
  MessageSquare,
  Tags,
  Hotel,
  Gift,
  WalletCards,
  ClipboardCopy,
  Bookmark,
} from "lucide-react";
import {
  calculate,
  defaults,
  tools,
  type Finding,
  type Inputs,
  type Tool,
} from "./decisions";
import {
  type Case,
  type Wallet,
  type Scenario,
  usd,
  plus,
  rules,
  products,
  day,
} from "./engine";
import { save, id } from "./forms";
import { encode, ics } from "./io";
const icons = [
  Hotel,
  Undo2,
  Search,
  ReceiptText,
  Gift,
  WalletCards,
  Users,
  Percent,
  Tags,
  MessageSquare,
  BookOpen,
];
const lookup = {
  id: "directory",
  title: "Check a merchant",
  desc: "Find issuer guidance and separate past results from promises.",
};
const catalog = [...tools, lookup];
export type Focus = {
  key: string;
  values?: Inputs;
  existing?: Scenario;
  link?: string[];
};
type Launch = (focus: Focus) => void;
function tryRun(t: Tool, values: Inputs): Finding | string {
  try {
    return calculate(t, values);
  } catch (e) {
    return e instanceof Error && e.message.length < 110
      ? e.message
      : "Check the amounts. Use at most two decimal places.";
  }
}
function Coast() {
  return (
    <svg
      viewBox="0 0 540 126"
      aria-hidden="true"
      preserveAspectRatio="xMidYMax slice"
      className="coast"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#c9dfd1" />
          <stop offset="1" stopColor="#ffedbf" />
        </linearGradient>
        <g id="palmtree" fill="#103f3b">
          <path d="M-4 98 Q15 47 0 0 Q21 37 4 98Z" />
          {[
            [-100, 0.83],
            [-69, 1],
            [-30, 0.86],
            [6, 0.69],
            [43, 1],
            [78, 0.88],
            [110, 0.8],
          ].map(([a, s]) => (
            <path
              key={a}
              transform={"rotate(" + a + ") scale(" + s + ")"}
              d="M0 0Q20 -24 48 -4 L36 -6 38 -2 31 -6 33 -2 25 -5 26 -2 16 -4 18 -1Z"
            />
          ))}
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0H540V126H0Z" />
      <circle cx="353" cy="52" r="32" fill="#fff7d1" />
      <path fill="#9cae93" d="M0 77L0 21 Q88 25 151 56T284 66Q355 61 393 77Z" />
      <path
        fill="#659687"
        d="M0 78V44Q67 42 129 57L270 78M540 28Q469 29 416 64L344 78H540Z"
      />
      <path fill="#549a92" d="M0 76H540V126H0z" />
      <path
        fill="#bdcdb1"
        d="M305 77h96l-75 3 72 4-84 2 66 4-58 2 75 4-75 2 52 3h-98l59-5-44-3 42-4-62-4 64-3z"
      />
      <path fill="#f6d295" d="M540 78Q384 83 325 108T55 125H540Z" />
      <path
        d="M540 78Q394 83 325 108T55 125"
        stroke="#fff6cc"
        strokeWidth="3"
        fill="none"
      />
      <path fill="#34766b" d="M0 70Q123 60 226 94L0 110Z" />
      {[0, 1, 2].map((i) => (
        <g
          key={i}
          transform={"translate(" + (i * 55 + 45) + " " + (i * 8 + 4) + ")"}
        >
          <path fill="#fbdea8" d="M-25 45H25V80H-25Z" />
          <path fill="#ad5a3e" d="M-31 46L-13 31H13L31 46Z" />
          {[-16, 0, 16].map((x) => (
            <path
              key={x}
              fill="#174e49"
              d={"M" + (x - 4) + " 78v-19a4 4 0 0 1 8 0v19Z"}
            />
          ))}
        </g>
      ))}
      <path fill="#16534b" d="M0 68Q57 72 127 93L278 119 0 126Z" />
      <use href="#palmtree" transform="translate(463 31) rotate(8)" />
      <use
        href="#palmtree"
        transform="translate(521 39) scale(.78) rotate(-15)"
      />
      <use href="#palmtree" transform="translate(13 22) scale(.65)" />
      <path
        fill="#103f3b"
        d="M390 126Q448 102 471 110T540 85V126ZM0 74L163 126H0Z"
      />
      <path
        d="M240 28q6 -3 10 3 4 -6 10 -3M269 19q5 -3 8 2 4 -5 9 -2"
        stroke="#285854"
        fill="none"
        strokeWidth="1.6"
      />
    </svg>
  );
}
function Directory({ w }: { w: Wallet }) {
  const [product, P] = useState("All"),
    [q, Q] = useState(""),
    [channel, C] = useState("Unconfirmed");
  const filtered = rules.filter(
    (r) =>
      (product === "All" || product === r.product) &&
      [r.title, r.note, r.product]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <div className="panel">
      <div className="eyebrow">
        {rules.length} issuer rules · {products.length} US cards
      </div>
      <h2>Does the purchase qualify?</h2>
      <p>
        Use Connect → Merchants to check live Hilton Aspire and Amex Gold dining
        lists.
      </p>
      <p>
        Search for a named partner, channel or benefit. A location or
        intermediary can change eligibility. Check the terms for the exact
        branch and payment method.
      </p>
      <label>
        Search benefits
        <input
          type="search"
          placeholder="Try Dunkin’, Resy or Costco"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      </label>
      <div className="pair">
        <label>
          Card
          <select value={product} onChange={(e) => P(e.target.value)}>
            {["All", ...products].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Purchase channel
          <select value={channel} onChange={(e) => C(e.target.value)}>
            {["Unconfirmed", "Direct", "Travel portal", "Third party"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </label>
      </div>
      <p className="callout">
        {channel === "Third party"
          ? "Check exclusions for delivery services and intermediaries."
          : channel === "Travel portal"
            ? "Verify the exact portal and whether payment must be prepaid."
            : "Check the actual merchant and location before relying on a credit."}{" "}
        No community data or branch-level verification.
      </p>
      <div role="status">{filtered.length} matching rules</div>
      {filtered.map((r) => {
        const events = w.events.filter(
          (e) => e.rule === r.id && e.date <= w.asOf,
        );
        const net = events.reduce(
          (s, e) =>
            s +
            (e.type === "credit"
              ? e.amount
              : e.type === "reversal"
                ? -e.amount
                : 0),
          0,
        );
        return (
          <details key={r.id} open={filtered.length === 1}>
            <summary>
              {r.title} · {r.product}
            </summary>
            <p>{r.note}</p>
            {r.cap > 0 && (
              <b>
                Up to {usd(r.cap)} · {r.period}
              </b>
            )}
            <p>
              {events.length
                ? "Your recorded activity for this benefit includes " +
                  usd(net) +
                  " in net credits across accounts. Prior postings cannot confirm this location."
                : "No personal evidence for this benefit."}
            </p>
            <a href={r.url} rel="noreferrer" target="_blank">
              Issuer reference ↗
            </a>{" "}
            · {r.checked}{" "}
            {w.asOf > plus(r.checked, 90) ? "· Recheck current terms" : ""}
          </details>
        );
      })}
      {!filtered.length && (
        <p>
          Unknown merchant. Try the card name or benefit instead. No match
          cannot establish ineligibility.
        </p>
      )}
    </div>
  );
}
function Cards({ launch }: { launch: Launch }) {
  return (
    <section className="tasklist">
      <div className="eyebrow">Decision tools</div>
      <h2>What are you trying to do?</h2>
      <div className="toolgrid">
        {catalog.map((t, i) => {
          const Icon = icons[i];
          return (
            <button key={t.id} onClick={() => launch({ key: t.id })}>
              <span className="stamp">
                <Icon />
              </span>
              <span>
                <b>{t.title}</b>
                <small>{t.desc}</small>
              </span>
              <ChevronRight />
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function Welcome({
  exploreRecovery,
  documents,
  openTools,
  start,
  upload,
  show,
  launch,
  restore,
}: {
  exploreRecovery: () => void;
  documents: () => void;
  openTools: (t: Tab) => void;
  start: () => void;
  upload: () => void;
  show: () => void;
  launch: Launch;
  restore: () => void;
}) {
  const t = tools[0],
    [v, V] = useState(defaults(t));
  const result = tryRun(t, v);
  return (
    <>
      <section className="welcome">
        <div className="intro">
          <div className="eyebrow">
            <ShieldCheck /> Credit card benefits tracker
          </div>
          <h1>
            Could an $80 <br />
            price drop{" "}
            <em>
              cost <br />
              you $220?
            </em>
          </h1>
          <p>
            See what happens to your credits before you cancel, return or
            rebook. Then check your statement to see what actually posted.
          </p>
          <div className="line">
            <button className="primary big" onClick={start}>
              Check my cards <ArrowRight />
            </button>
            <button className="big" onClick={upload}>
              <FileUp />
              Import a statement
            </button>
          </div>
          <div className="line">
            <button className="link" onClick={restore}>
              Open a backup
            </button>
            ·
            <button className="link" onClick={() => launch({ key: "refund" })}>
              Try a refund <ChevronRight />
            </button>
          </div>
        </div>
        <section className="sample">
          <div className="scene">
            <Coast />
            <span>Fictional booking · Live example</span>
          </div>
          <div className="inside">
            <div className="between">
              <b>Original stay</b>
              <span>
                $600 − $300 credit = <b>$300</b>
              </span>
            </div>
            <div className="pair">
              <label>
                Replacement price ($)
                <input
                  inputMode="decimal"
                  value={v.quote}
                  onChange={(e) => V({ ...v, quote: e.target.value })}
                />
              </label>
              <label>
                New $300 credit
                <select
                  value={v.eligible}
                  onChange={(e) => V({ ...v, eligible: e.target.value })}
                >
                  {["Ineligible", "Qualifies", "Unknown"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cond">
              Same stay · Free cancellation · Old credit reversed
            </div>
            <div
              aria-live="polite"
              className={
                "verdict " +
                (typeof result !== "string" &&
                result.headline.includes("better")
                  ? "positive"
                  : "")
              }
            >
              {typeof result === "string" ? (
                result
              ) : (
                <>
                  <div>
                    <small>Rebooking</small>
                    <strong>{result.headline}</strong>
                  </div>
                  <span>
                    New net cost
                    <br />
                    <b>{result.lines[2][1]}</b>
                  </span>
                </>
              )}
            </div>
            <div className="between">
              <button
                className="link"
                onClick={() => launch({ key: "rebook", values: v })}
              >
                Check all assumptions <ArrowRight />
              </button>
              <button className="link quiet" onClick={() => V(defaults(t))}>
                Reset
              </button>
            </div>
          </div>
        </section>
      </section>
      <Shortcuts open={openTools} />
      <div className="launchers">
        <button onClick={exploreRecovery}>
          <ShieldCheck />
          Try a $10 recovery <ArrowRight />
        </button>
        <button onClick={documents}>
          <FileUp />
          Read a document <ArrowRight />
        </button>
        <button onClick={() => openTools("family")}>
          <Users />
          Plan together <ArrowRight />
        </button>
      </div>
      <section className="demolink">
        <div className="line">
          <span className="stamp">
            <ReceiptText />
          </span>
          <div>
            <b>A $100 credit saved this household $12.</b>
            <small>Explore a shared card, a reversal and a missing $10.</small>
          </div>
        </div>
        <button onClick={show}>
          Try the example <ArrowUpRight />
        </button>
      </section>
      <Cards launch={launch} />
    </>
  );
}
function Details({ r, t, v }: { r: Finding; t: Tool; v: Inputs }) {
  const [draft, D] = useState(r.draft || ""),
    [copied, C] = useState(false),
    [copyError, copyFail] = useState(false);
  const summary = [
    t.title,
    "Hypothetical comparison • no funds moved",
    r.headline,
    ...r.lines.map(([k, s]) => k + " • " + s),
    r.action,
    "Assumptions",
    ...t.fields.map((f) => f.label + " • " + v[f.key]),
    draft,
  ].join("\n");
  return (
    <>
      <div className="resultpanel" aria-live="polite">
        <div className="eyebrow">Scenario result</div>
        <h2>{r.headline}</h2>
        {r.lines.map(([k, s]) => (
          <div className="between detail" key={k}>
            <span>{k}</span>
            <b>{s}</b>
          </div>
        ))}
        <p>{r.action}</p>
      </div>
      {r.deadline && (
        <div className="between">
          <b>{r.deadline}</b>
          <button
            onClick={() =>
              save(ics(id(), r.deadline!, "Review card decision"), "review.ics")
            }
          >
            <CalendarPlus />
            Calendar
          </button>
        </div>
      )}
      {r.draft && (
        <>
          <label>
            Draft for your review
            <textarea
              rows={5}
              value={draft}
              maxLength={1200}
              onChange={(e) => {
                D(e.target.value);
                C(false);
              }}
            />
          </label>
          <small>
            Keep identifiers out. Draft edits appear in your export only.
            Nothing is sent.
          </small>
        </>
      )}
      <div className="line">
        <button
          onClick={() =>
            save(
              '<!doctype html><html lang="en"><meta charset="utf-8"><title>CardGuard review</title><h1>CardGuard</h1><pre style="white-space:pre-wrap;font:15px/1.55 system-ui">' +
                encode(summary) +
                "</pre></html>",
              "comparison.html",
            )
          }
        >
          <Download />
          Export
        </button>
        {r.draft && (
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft);
                C(true);
                copyFail(false);
              } catch {
                C(false);
                copyFail(true);
              }
            }}
          >
            <ClipboardCopy />
            {copied ? "Copied" : "Copy draft"}
          </button>
        )}
      </div>
      {copyError && (
        <small role="status">
          Select the draft above and copy it manually.
        </small>
      )}
      {r.source && (
        <p>
          <a href={r.source} target="_blank" rel="noreferrer">
            {t.id === "interest" ? "CFPB guide" : "Example issuer terms"} ↗
          </a>{" "}
          · Dec 27, 2026
        </p>
      )}
    </>
  );
}
export function Planner({
  focus,
  launch,
  w,
  saveCase,
}: {
  focus?: Focus;
  launch: Launch;
  w: Wallet;
  saveCase: (s: Scenario) => void;
}) {
  let current = focus || { key: "rebook" },
    t = tools.find((x) => x.id === current.key) || tools[0],
    old = current.existing;
  const [v, V] = useState<Inputs>(old?.values || current.values || defaults(t)),
    [title, T] = useState(old?.title || t.title),
    [when, B] = useState(old?.due || ""),
    [err, E] = useState(""),
    [basis, A] = useState<Scenario["basis"]>(
      old?.basis ||
        (current.link
          ? "From wallet"
          : JSON.stringify(v) === JSON.stringify(defaults(t))
            ? "Example"
            : "Edited"),
    );
  let r = tryRun(t, v);
  const resultRef = React.useRef<HTMLElement>(null);
  function saveIt() {
    if (typeof r === "string") return;
    if (!title.trim() || title.length > 70 || /\d(?:[ -]*\d){8}/.test(title)) {
      E("Use a short label without account numbers.");
      return;
    }
    if (when && !day.safeParse(when).success) {
      E("Check the reminder date.");
      return;
    }
    saveCase({
      id: old?.id || id(),
      title,
      updated: w.asOf,
      tool: t.id as Scenario["tool"],
      values: v,
      basis,
      due: when || r.deadline,
      state: old?.state || "Open",
      link: current.link || old?.link,
    });
  }
  return (
    <>
      <div className="toolselect">
        <label>
          Choose a tool
          <select
            value={current.key}
            onChange={(e) => launch({ key: e.target.value })}
          >
            <option value="all">All tools</option>
            {catalog.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => launch({ key: "all" })}>
          All tools <ArrowRight />
        </button>
      </div>
      {current.key === "directory" ? (
        <Directory w={w} />
      ) : current.key === "all" ? (
        <Cards launch={launch} />
      ) : (
        <div className="grid play">
          <section className="panel">
            <div className="between">
              <div className="eyebrow">
                {basis === "Example"
                  ? "Fictional example"
                  : basis === "From wallet"
                    ? "Wallet snapshot · check assumptions"
                    : "Edited scenario"}
              </div>
              <div className="line">
                <button
                  className="link"
                  onClick={() =>
                    launch({
                      key: t.id,
                      values: Object.fromEntries(
                        t.fields.map((f) => [
                          f.key,
                          f.choices?.includes("Unknown")
                            ? "Unknown"
                            : f.key === "today"
                              ? w.asOf
                              : "",
                        ]),
                      ),
                    })
                  }
                >
                  Start blank
                </button>
                <button className="link" onClick={() => launch({ key: t.id })}>
                  Load example
                </button>
              </div>
            </div>
            <h2>{t.title}</h2>
            <p>{t.desc} Edit every assumption before relying on the result.</p>
            <button
              className="jump"
              onClick={() => {
                resultRef.current?.focus();
                resultRef.current?.scrollIntoView({ block: "start" });
              }}
            >
              {typeof r === "string" ? "Check inputs" : r.headline}{" "}
              <ArrowRight />
            </button>
            <div className="pair inputs">
              {t.fields.map((f) => (
                <label key={f.key}>
                  {f.label}
                  {!f.date &&
                  !f.integer &&
                  !f.choices &&
                  !f.label.includes("%") &&
                  !f.label.includes("dollars")
                    ? " ($)"
                    : ""}
                  {f.choices ? (
                    <select
                      value={v[f.key] ?? ""}
                      onChange={(e) => {
                        A("Edited");
                        V({ ...v, [f.key]: e.target.value });
                      }}
                    >
                      <option value="" disabled>
                        Choose…
                      </option>
                      {f.choices.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      autoComplete="off"
                      type={f.date ? "date" : "text"}
                      maxLength={15}
                      inputMode={
                        f.date ? undefined : f.integer ? "numeric" : "decimal"
                      }
                      value={v[f.key] ?? ""}
                      onChange={(e) => {
                        V({ ...v, [f.key]: e.target.value });
                        A("Edited");
                      }}
                    />
                  )}
                </label>
              ))}
            </div>
            <button
              className="jump"
              onClick={() => {
                resultRef.current?.focus();
                resultRef.current?.scrollIntoView({ block: "start" });
              }}
            >
              See result <ArrowRight />
            </button>
            <small>
              USD · Enter 0 for any costs that do not apply. Your wallet totals
              will not change. Any unchanged example fields are hypothetical.
            </small>
          </section>
          <section ref={resultRef} tabIndex={-1} className="panel outcomes">
            {typeof r === "string" ? (
              <p className="notice" role="alert">
                {r}
              </p>
            ) : (
              <Details key={JSON.stringify(v)} t={t} v={v} r={r} />
            )}
            <div className="saver">
              <div className="pair">
                <label>
                  Case nickname
                  <input
                    value={title}
                    maxLength={70}
                    onChange={(e) => T(e.target.value)}
                  />
                </label>
                <label>
                  Case review date
                  <input
                    type="date"
                    value={when}
                    onChange={(e) => B(e.target.value)}
                  />
                </label>
              </div>
              {err && <p role="alert">{err}</p>}
              <button
                className="primary"
                disabled={typeof r === "string"}
                onClick={saveIt}
              >
                <Bookmark />
                {old ? "Update case" : "Save to Cases"}
              </button>
              <small>
                Saved in this tab. Export an encrypted backup to keep it.
              </small>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
export function Casebook({
  w,
  launch,
  list,
  open,
  update,
}: {
  w: Wallet;
  launch: Launch;
  list: Case[];
  open: (c: Case) => void;
  update: (items: Scenario[]) => void;
}) {
  const saved = w.scenarios || [],
    pending = list.filter(
      (c) =>
        c.check ||
        c.flag ||
        [
          "Pending",
          "Partially credited",
          "Check eligibility",
          "Check statement",
          "Check posting window",
        ].includes(c.status),
    );
  const set = (s: Scenario, patch: Partial<Scenario>) =>
    update(saved.map((x) => (x.id === s.id ? { ...x, ...patch } : x)));
  return (
    <>
      <div className="grid play">
        <section className="panel">
          <div className="eyebrow">Statement follow-ups</div>
          <h2>
            {pending.length} open {pending.length === 1 ? "group" : "groups"}
          </h2>
          <p>
            Review each item before contacting your issuer. Only overdue,
            supported gaps count toward the total to check.
          </p>
          {pending.map((c) => (
            <button className="row" key={c.key} onClick={() => open(c)}>
              <span>
                {c.r.title}
                <small>
                  {c.a.alias} · {c.date}
                </small>
              </span>
              <span>
                {c.check ? usd(c.check) : "Review"}
                <small>{c.status}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          <button className="link" onClick={() => launch({ key: "missing" })}>
            Test a split purchase <ArrowRight />
          </button>
        </section>
        <section className="panel">
          <div className="eyebrow">Local casebook</div>
          <h2>
            {saved.length} saved {saved.length === 1 ? "scenario" : "scenarios"}
          </h2>
          <p>
            These are planning estimates. Resolving a case does not record a
            posting or a refund. Use Activity for actual events.
          </p>
          <button className="primary" onClick={() => launch({ key: "all" })}>
            New scenario <ArrowRight />
          </button>
        </section>
      </div>
      {[...saved]
        .sort(
          (x, y) =>
            Number(x.state === "Resolved") - Number(y.state === "Resolved") ||
            (x.due || "9999").localeCompare(y.due || "9999"),
        )
        .map((s) => {
          let t = tools.find((t) => t.id === s.tool)!,
            r = tryRun(t, s.values),
            related = list.find((c) =>
              s.link?.some((l) => c.events.some((e) => e.id === l)),
            );
          return (
            <div className="panel section" key={s.id}>
              <div className="between">
                <div>
                  <div className="eyebrow">
                    {s.state} · {s.basis}
                  </div>
                  <h3>{s.title}</h3>
                  <p>
                    {typeof r === "string" ? "Review assumptions" : r.headline}{" "}
                    · saved {s.updated}
                  </p>
                </div>
                <div className="line">
                  <button onClick={() => launch({ key: s.tool, existing: s })}>
                    Open case <ChevronRight />
                  </button>
                  <button
                    onClick={() =>
                      set(s, {
                        state: s.state === "Resolved" ? "Open" : "Resolved",
                      })
                    }
                  >
                    {s.state === "Resolved" ? "Reopen" : "Resolve"}
                  </button>
                  <button
                    onClick={() => update(saved.filter((x) => x.id !== s.id))}
                  >
                    Remove
                  </button>
                </div>
              </div>
              {related && (
                <button className="link" onClick={() => open(related)}>
                  Linked group now · {related.status} · {usd(related.net)} net{" "}
                  <ArrowRight />
                </button>
              )}
              {s.state !== "Resolved" && (
                <div className="line">
                  {s.due && (
                    <button
                      onClick={() => save(ics(s.id, s.due!), "reminder.ics")}
                    >
                      <CalendarPlus />
                      {s.due} ·{" "}
                      {s.due <= w.asOf ? "Review now" : "Add reminder"}
                    </button>
                  )}
                  <button
                    className="link"
                    onClick={() =>
                      set(s, { state: "Waiting", due: plus(w.asOf, 7) })
                    }
                  >
                    Review in 7 days
                  </button>
                </div>
              )}
            </div>
          );
        })}
    </>
  );
}
export function fromPurchase(c: Case, key: string): Focus {
  const t = tools.find((x) => x.id === key)!,
    v = defaults(t);
  const amount = c.events.reduce(
    (n, e) =>
      n +
      (e.type === "purchase" ? e.amount : e.type === "refund" ? -e.amount : 0),
    0,
  );
  if (key === "refund")
    Object.assign(v, {
      spend: String(amount / 100),
      credit: String(c.net / 100),
      min:
        c.r.threshold && c.r.thresholdMode !== "single"
          ? String(c.r.threshold / 100)
          : "",
      refund: "",
    });
  if (key === "rebook")
    Object.assign(v, {
      old: String(amount / 100),
      posted: String(c.net / 100),
      quote: "",
      loss: "Unknown",
      eligible: "Unknown",
      reward: "",
      same: "Unknown",
    });
  return { key, values: v, link: c.events.slice(0, 100).map((e) => e.id) };
}
