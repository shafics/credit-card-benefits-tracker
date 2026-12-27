import React, { useMemo, useState } from "react";
import {
  audit,
  rules,
  usd,
  plus,
  localDay,
  type Wallet,
  type Case,
  type Rule,
} from "./engine";
import { api, type Session } from "./network";
import "./outcomes.css";

const catalog = rules.filter((r) => r.kind === "statement");
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
type Summary = { contributed: boolean } & (
  | { sufficient: false }
  | { sufficient: true; count: number; posted: number; percent: number }
);
async function digest(
  rule: Rule,
  merchant: string,
  branch: string,
  channel: string,
) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify([
        "merchant-us-v1",
        rule.id,
        rule.version,
        clean(merchant),
        clean(branch),
        channel,
      ]),
    ),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
// Input ties a single recent statement purchase to a specific rule. The
// person identifies their own merchant and location. No raw rows leave here.
function observed(c: Case, w: Wallet, rule: Rule) {
  const buys = c.events.filter((e) => e.type === "purchase");
  if (
    buys.length !== 1 ||
    w.demo ||
    c.flag ||
    !c.expected ||
    c.a.product !== rule.product ||
    (Object.keys({ ...rule, ...c.r }) as (keyof Rule)[]).some(
      (field) =>
        !["active", "snooze", "owner"].includes(field) &&
        c.r[field] !== rule[field],
    ) ||
    !c.r.active ||
    !c.window ||
    c.events.some(
      (e) =>
        e.source !== "statement" || !["purchase", "credit"].includes(e.type),
    )
  )
    return;
  const purchase = buys[0],
    today = localDay(w.zone);
  if (
    !purchase.eligible ||
    (c.r.owner && purchase.holder !== c.r.owner) ||
    purchase.date > today ||
    w.asOf > today ||
    plus(purchase.date, 90) <= today ||
    !c.a.from ||
    !c.a.to ||
    c.a.from > purchase.date ||
    c.a.to < w.asOf ||
    plus(rule.checked, 90) < today ||
    w.events.some(
      (e) =>
        e.account === c.a.id &&
        e.type === "review" &&
        e.date >= purchase.date &&
        e.date <= w.asOf,
    )
  )
    return;
  if (c.status === "Posted" && c.posted === c.expected && c.posted > 0)
    return true;
  if (
    c.status === "Worth following up" &&
    c.due &&
    c.due < w.asOf &&
    c.net === 0 &&
    w.recovery?.some(
      (r) =>
        r.purchase === purchase.id &&
        r.expected === c.expected &&
        r.initial === 0 &&
        r.contacted &&
        r.declined &&
        r.contacted >= r.opened &&
        r.opened > c.due! &&
        r.declined >= r.contacted &&
        r.declined <= w.asOf,
    )
  )
    return false;
}

export function Outcomes({ w, session }: { w: Wallet; session?: Session }) {
  const [ruleId, R] = useState(catalog[0].id),
    [merchant, M] = useState(""),
    [branch, B] = useState(""),
    [channel, C] = useState(""),
    [consent, A] = useState(false),
    [choice, F] = useState(""),
    [result, D] = useState<Summary>(),
    [busy, H] = useState(false),
    [message, T] = useState(""),
    [confirm, X] = useState(false);
  const rule = catalog.find((r) => r.id === ruleId)!;
  const list = useMemo(() => audit(w).list, [w]);
  const related = useMemo(
    () =>
      list
        .filter(
          (c) =>
            c.r.id === rule.id &&
            c.r.version === rule.version &&
            c.a.product === rule.product,
        )
        .map((c) => ({ c, posted: observed(c, w, rule) })),
    [list, rule, w],
  );
  const selected = related.find(({ c }) => c.key === choice);
  const ready =
    clean(merchant).length > 1 && clean(branch).length > 1 && !!channel;
  const available = session && !w.demo;
  function reset() {
    A(false);
    D(undefined);
    F("");
    T("");
    X(false);
  }
  async function send(action: "lookup" | "share" | "withdraw") {
    if (!session || !available || busy) return;
    H(true);
    T("");
    D(undefined);
    try {
      const auth = session.auth;
      if (action === "withdraw") {
        await api("outcomes", { auth, action, confirm });
        X(false);
        A(false);
        T("Reports withdrawn for this key.");
        return;
      }
      if (!ready) return;
      const cohort = await digest(rule, merchant, branch, channel);
      const update = action === "share";
      if (update && (!consent || selected?.posted === undefined)) return;
      const status = await api<Summary>("outcomes", {
        auth,
        cohort,
        action,
        ...(update ? { posted: selected?.posted, consent } : {}),
      });
      D(status);
      A(false);
      if (update)
        T(
          "Your report is saved. Repeating it replaces this key’s previous result.",
        );
    } catch (e) {
      T(e instanceof Error ? e.message : "Could not check reports. Try later.");
    } finally {
      H(false);
    }
  }
  return (
    <section className="panel section outcome-panel">
      <div className="eyebrow">Merchant outcomes · Last 90 days</div>
      <h2>Did the credit actually post?</h2>
      <p>
        Compare reports for one benefit, location and payment channel. Your
        issuer’s terms always govern. A listing or prior success cannot confirm
        eligibility.
      </p>
      <div className="grid cloudgrid">
        <div>
          <label>
            Statement benefit
            <select
              value={ruleId}
              disabled={busy}
              onChange={(e) => {
                reset();
                R(e.target.value);
              }}
            >
              {catalog.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.product} · {r.title}
                </option>
              ))}
            </select>
          </label>
          <p className="callout">
            {rule.note}{" "}
            <a href={rule.url} target="_blank" rel="noreferrer">
              Issuer terms ↗
            </a>
          </p>
          <small>
            Rule v{rule.version} · Checked {rule.checked} ·{" "}
            {rule.days
              ? rule.days + " calendar days to post"
              : "Verify the posting window with your issuer"}
          </small>
          <label>
            Merchant name
            <input
              value={merchant}
              autoComplete="off"
              disabled={busy}
              placeholder="Public business name"
              maxLength={120}
              onChange={(e) => {
                reset();
                M(e.target.value);
              }}
            />
          </label>
          <label>
            Branch or web store
            <input
              value={branch}
              autoComplete="off"
              disabled={busy}
              placeholder="City and branch, or shop domain"
              maxLength={120}
              onChange={(e) => {
                reset();
                B(e.target.value);
              }}
            />
          </label>
          <label>
            Payment channel
            <select
              disabled={busy}
              value={channel}
              onChange={(e) => {
                reset();
                C(e.target.value);
              }}
            >
              <option value="">Select channel</option>
              {[
                "Direct in person",
                "Direct online",
                "Issuer portal",
                "Third-party checkout",
              ].map((ch) => (
                <option key={ch}>{ch}</option>
              ))}
            </select>
          </label>
          <small>
            Leave personal details out. Looking up a group sends a hash of its
            merchant, branch, channel and benefit version with your account
            credential. The service may infer a known location from the hash.
            The names stay here.
          </small>
          {available ? (
            <button
              className="primary"
              disabled={!ready || busy}
              onClick={() => send("lookup")}
            >
              Look up reported outcomes
            </button>
          ) : (
            <p>
              Unlock your own key under Plans to check community reports. Local
              guidance stays available without a key.
            </p>
          )}
          <div role="status">
            {(busy || message) && (
              <p className="notice">{busy ? "Checking reports…" : message}</p>
            )}
            {result && (
              <div className="outcome-score">
                {result.sufficient ? (
                  <>
                    <b>
                      {result.posted} of {result.count} posted ·{" "}
                      {result.percent}%
                    </b>
                    <small>
                      Only resolved, voluntarily reported outcomes from the past
                      90 days. This sample may be biased. One key may not
                      represent one person.
                    </small>
                  </>
                ) : (
                  <b>
                    Insufficient evidence · At least 20 reporting keys required
                  </b>
                )}
                {result.contributed && (
                  <small>You have a current report for this group.</small>
                )}
              </div>
            )}
          </div>
        </div>
        <div>
          <h3>Check your statement first</h3>
          <p>
            {related.length
              ? related.length +
                " purchase groups under this rule in your wallet."
              : "No activity for this benefit."}{" "}
            Confirm the exact location yourself. The wallet does not record the
            merchant or channel for you.
          </p>
          <small>
            Only a fully posted credit or an explicit issuer decline following a
            missed deadline qualifies. Requires one eligible statement purchase
            in the past 90 days, complete coverage and a matching active rule.
            Pending credits, manual entries, reversals and examples stay out.
          </small>
          {related.length > 0 && (
            <label>
              Choose your own statement group
              <select
                disabled={busy}
                value={choice}
                onChange={(e) => {
                  F(e.target.value);
                  A(false);
                  T("");
                }}
              >
                <option value="">Review evidence</option>
                {related.map(({ c, posted }) => (
                  <option key={c.key} value={c.key}>
                    {c.a.alias} · {c.date} · {c.group} ·{" "}
                    {posted === true
                      ? "Posted"
                      : posted === false
                        ? "Declined"
                        : c.status + " (local)"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <p className="callout">
              Expected {usd(selected.c.expected)} · Net on statement{" "}
              {usd(selected.c.posted)} ·{" "}
              {selected.c.due
                ? "Check after " + selected.c.due
                : "Posting deadline unknown"}
              .{" "}
              {selected.posted === undefined
                ? "This group is excluded."
                : selected.posted
                  ? "Full credit posted."
                  : "Issuer declined."}
            </p>
          )}
          {available && (
            <>
              <label className="tick">
                <input
                  type="checkbox"
                  disabled={!ready || selected?.posted === undefined || busy}
                  checked={consent}
                  onChange={(e) => A(e.target.checked)}
                />
                I confirm this is my own outcome at the exact location and
                channel above. Share the group hash and posted or declined
                status. No transaction dates, amounts or receipt files are sent.
              </label>
              <button
                disabled={
                  busy || !consent || !ready || selected?.posted === undefined
                }
                onClick={() => send("share")}
              >
                Contribute this result
              </button>
              <small>
                The service records a key-specific identifier and submission
                time. Update your report if the outcome changes. You can remove
                all reports for this key.
              </small>
              {confirm ? (
                <div className="line">
                  <button disabled={busy} onClick={() => send("withdraw")}>
                    Confirm withdrawal
                  </button>
                  <button disabled={busy} onClick={() => X(false)}>
                    Keep reports
                  </button>
                </div>
              ) : (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => X(true)}
                >
                  Withdraw my reports
                </button>
              )}
            </>
          )}
          <details>
            <summary>How to read the rate · Fictional example</summary>
            <p>
              18 posted and 6 issuer declines from 24 separate keys give 75%
              reported success. Five unresolved cases would not change the
              calculation. This example never enters live results.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
