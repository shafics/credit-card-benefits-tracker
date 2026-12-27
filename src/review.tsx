import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  ScanText,
  FileDown,
  Landmark,
} from "lucide-react";
import {
  type Case,
  type Recovery,
  type Wallet,
  audit,
  usd,
  cents,
} from "./engine";

import {
  alerts,
  recoverySummary,
  trackRecovery,
  purchaseId,
  applyMatches,
} from "./recovery";
import { save } from "./forms";
import "./review.css";
type Props = {
  w: Wallet;
  commit: (w: Wallet, t: string) => void;
  open: (c: Case) => void;
  go: (n: number) => void;
  bank: () => void;
  start: () => void;
};
export function RecoveryView({ w, commit, open, go, bank, start }: Props) {
  const [month, select] = useState(""),
    [fee, F] = useState(
      w.subscriptionPaid === undefined ? "" : String(w.subscriptionPaid / 100),
    ),
    [error, E] = useState("");
  useEffect(
    () =>
      F(
        w.subscriptionPaid === undefined
          ? ""
          : String(w.subscriptionPaid / 100),
      ),
    [w.subscriptionPaid],
  );
  const { list, totals } = useMemo(() => audit(w), [w]);
  const { cases, posted, recovered, net, roi } = recoverySummary(
    w,
    month,
    list,
  );
  const all = recoverySummary(w, "", list);
  const pending = list.filter(
    (c) => c.check > 0 && !cases.some((x) => x.c === c),
  );
  const items = alerts(w);
  const months = [
    ...new Set(
      [
        ...w.events.map((e) => e.date.slice(0, 7)),
        w.asOf.slice(0, 7),
        ...(w.recovery || []).map((r) => r.proof?.date.slice(0, 7) || ""),
      ].filter(Boolean),
    ),
  ]
    .sort()
    .reverse();
  const change = (r: Recovery, patch: Partial<Recovery>, text: string) =>
    commit(
      {
        ...w,
        recovery: w.recovery?.map((p) =>
          p.purchase === r.purchase ? { ...r, ...patch } : p,
        ),
      },
      text,
    );
  function report() {
    const lines = [
      "CardGuard • " + (w.demo ? "Fictional example" : "Private summary"),
      month || "All periods",
      "As of " + w.asOf,
      "Net statement credits " + usd(posted),
      "Documented corrections retained " + usd(recovered),
      "Current amount to check " + usd(totals.check),
      "Current net across all recorded periods after entered service cost " +
        (all.net === undefined ? "Unknown" : usd(all.net)),
      "Corrections require a statement posting and your confirmation of the issuer response. Ordinary postings, estimates and open amounts are excluded.",
      ...cases.map(
        (x, i) =>
          "Case " +
          (i + 1) +
          " · " +
          x.state +
          " · now retained from documented corrections " +
          usd(x.recovered),
      ),
    ];
    save(lines.join("\n"), "cardguard-recovery.txt");
  }
  return (
    <div className="cg-review">
      <section className="recovery-band">
        <div>
          <div className="eyebrow">
            <ShieldCheck /> Documented corrections
          </div>
          <strong data-testid="verified">{usd(recovered)}</strong>
          <p>
            Retained credit backed by a statement and your confirmation of an
            issuer correction.
          </p>
        </div>
        <div>
          <label>
            Report period
            <select value={month} onChange={(e) => select(e.target.value)}>
              <option value="">All recorded periods</option>
              {months.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <p>
            Net statement credits <b>{usd(posted)}</b>
          </p>
          <p>
            To check now <b>{usd(totals.check)}</b>
          </p>
          <button onClick={report}>
            <FileDown />
            Download summary
          </button>
        </div>
      </section>
      <p className="muted">
        Report through {w.asOf}. Corrections use the confirmation month and
        reflect subsequent reversals. They are already included in posted
        credits.
      </p>
      <div className="review-cols">
        <div>
          <section className="panel">
            <div className="eyebrow">Follow-up queue</div>
            <h2>
              {pending.length
                ? "Ready to investigate"
                : cases.length
                  ? "Tracking your credits"
                  : "Start with a statement"}
            </h2>
            {pending.length === 0 && cases.length === 0 && (
              <p>
                Attach a purchase and check the posting window. Ambiguous
                matches stay in review.
              </p>
            )}
            {!w.accounts.length && (
              <div className="line">
                <button className="primary" onClick={() => go(9)}>
                  <ScanText />
                  Read a document
                </button>
                <button onClick={start}>Try a $10 recovery</button>
              </div>
            )}
            {pending.map((c) => (
              <article key={c.key} className="rv-case">
                <h3>
                  {c.r.title} · {usd(c.check)} to verify
                </h3>
                <p>
                  {c.a.alias} · Expected {usd(c.expected)}, received{" "}
                  {usd(c.net)}. Waiting period ended {c.due}.
                </p>
                <div className="line">
                  <button
                    className="primary"
                    onClick={() => {
                      try {
                        commit(
                          trackRecovery(w, c),
                          "Tracking this credit. No financial entries changed.",
                        );
                      } catch (e) {
                        E((e as Error).message);
                      }
                    }}
                  >
                    Track missing credit
                  </button>
                  <button onClick={() => open(c)}>Review packet</button>
                </div>
              </article>
            ))}
            {cases.map((x) => {
              const { record: r, c } = x;
              return (
                <article key={r.purchase} className="rv-case">
                  <div className="between">
                    <h3>{c?.r.title || "Missing link"}</h3>
                    <span className="rv-tag">{x.state}</span>
                  </div>
                  <p>
                    Opened {r.opened} · {usd(r.expected - r.initial)}{" "}
                    outstanding at opening.
                  </p>
                  {c && (
                    <>
                      <p>
                        {usd(c.net)} linked today · {usd(x.gap)} difference ·{" "}
                        {usd(x.recovered)} documented.
                      </p>
                      {r.contacted && (
                        <small>
                          Contact recorded {r.contacted}
                          {r.declined ? " · Declined " + r.declined : ""}
                        </small>
                      )}
                      {!x.uncertain && !r.contacted && x.gap > 0 && (
                        <button
                          className="primary"
                          onClick={() =>
                            change(
                              r,
                              { contacted: w.asOf },
                              "Recorded contact on the reporting date. No message sent.",
                            )
                          }
                        >
                          I contacted the issuer
                        </button>
                      )}
                      {r.contacted && !r.declined && x.gap > 0 && (
                        <button
                          onClick={() =>
                            change(
                              r,
                              { declined: w.asOf },
                              "Recorded issuer decision",
                            )
                          }
                        >
                          Issuer declined
                        </button>
                      )}
                      {x.state === "Reopened after reversal" && (
                        <p>
                          Review the reversal before making a new inquiry. The
                          old correction is excluded.
                        </p>
                      )}
                      {w.demo &&
                        !c.events.some((e) => e.id === "sample_correction") &&
                        x.gap === 1000 &&
                        !c.flag &&
                        r.purchase === purchaseId(c) &&
                        c.r.id === "stream" && (
                          <button
                            onClick={() => {
                              const t = {
                                id: "sample_correction",
                                amount: 1000,
                                date: w.asOf,
                                direction: "in" as const,
                                label: "Streaming credit",
                              };
                              const { label, ...row } = t;
                              const e = applyMatches(
                                w,
                                [
                                  {
                                    ...row,
                                    account: c.a.id,
                                    holder: c.a.holders[0],
                                    type: "review",
                                    source: "statement",
                                  },
                                ],
                                [t],
                                c.a.id,
                                true,
                              );
                              commit(
                                { ...w, events: [...w.events, ...e] },
                                "Matched an example statement credit. Attribution still needs confirmation.",
                              );
                            }}
                          >
                            Simulate $10 posting
                          </button>
                        )}
                      {r.contacted &&
                        !x.uncertain &&
                        !x.reversed &&
                        !x.verified &&
                        x.posts
                          .filter(
                            (e) =>
                              e.date >= r.contacted! && e.amount <= x.received,
                          )
                          .map((e) => (
                            <div className="rv-proof" key={e.id}>
                              <b>
                                Did the issuer confirm this {usd(e.amount)}{" "}
                                adjustment?
                              </b>
                              <p>
                                Choose only if you checked a written decision
                                linking this posting to your inquiry. A payment
                                after contact alone does not qualify.
                              </p>
                              {(
                                [
                                  "Secure message",
                                  "Letter",
                                  "Case decision",
                                ] as const
                              ).map((method) => (
                                <button
                                  key={method}
                                  onClick={() =>
                                    change(
                                      r,
                                      {
                                        proof: {
                                          date: w.asOf,
                                          credit: e.id,
                                          amount: e.amount,
                                          method,
                                        },
                                        declined: undefined,
                                      },
                                      "Correction recorded using your attestation.",
                                    )
                                  }
                                >
                                  {method} confirms {usd(e.amount)}
                                </button>
                              ))}
                            </div>
                          ))}
                      {x.verified && (
                        <p>
                          <CheckCircle2 /> {r.proof?.method} · Confirmed by you{" "}
                          {r.proof?.date}.
                        </p>
                      )}
                      {!r.contacted && !x.gap && (
                        <p>
                          Counted as an ordinary posting. No recovery
                          attributed.
                        </p>
                      )}
                      {w.demo &&
                        c.events.some((e) => e.id === "sample_correction") &&
                        !c.events.some((e) => e.id === "sample_back") && (
                          <button
                            onClick={() =>
                              commit(
                                {
                                  ...w,
                                  events: [
                                    ...w.events,
                                    {
                                      id: "sample_back",
                                      date: w.asOf,
                                      amount: 1000,
                                      account: c.a.id,
                                      rule: c.r.id,
                                      group: c.group,
                                      holder: c.a.holders[0],
                                      source: "statement",
                                      type: "reversal",
                                    },
                                  ],
                                },
                                "Example reversal recorded",
                              )
                            }
                          >
                            Simulate reversal
                          </button>
                        )}
                      <div>
                        <button className="link" onClick={() => open(c)}>
                          See ledger and draft <ArrowRight />
                        </button>
                      </div>
                    </>
                  )}
                  <button
                    className="link"
                    onClick={() =>
                      commit(
                        {
                          ...w,
                          recovery: w.recovery?.filter(
                            (p) => p.purchase !== r.purchase,
                          ),
                        },
                        "Stopped tracking. Transactions preserved.",
                      )
                    }
                  >
                    Stop tracking
                  </button>
                </article>
              );
            })}
            {error && <p role="alert">{error}</p>}
          </section>
          <section className="panel">
            <div className="eyebrow">All recorded periods</div>
            <h2>Was the service worth it?</h2>
            <p>
              Enter the CardGuard fees you actually paid for the same period.
              Use zero for a free preview. Card annual fees are separate.
            </p>
            <label>
              CardGuard cost ($)
              <input
                inputMode="decimal"
                value={fee}
                onChange={(e) => F(e.target.value)}
              />
            </label>
            <button
              onClick={() => {
                try {
                  commit(
                    {
                      ...w,
                      subscriptionPaid: fee.trim() ? cents(fee) : undefined,
                    },
                    "Updated service cost",
                  );
                  E("");
                } catch {
                  E(
                    "Enter a nonnegative USD cost with up to two decimal places.",
                  );
                }
              }}
            >
              Compare cost
            </button>
            <p className="rv-total">
              {all.net === undefined
                ? "Enter a cost to compare"
                : usd(all.net) +
                  " after service fees" +
                  (all.roi !== undefined ? " · " + all.roi + "% return" : "")}
            </p>
            <small>
              Documented corrections minus service cost. Percentage uses the
              cost as denominator. Ordinary credits and hypothetical savings are
              excluded.
            </small>
          </section>
        </div>
        <aside>
          <section className="panel">
            <div className="eyebrow">
              <Bell /> Alerts · {items.length}
            </div>
            <h2>Next actions</h2>
            {items.length === 0 && (
              <p>No urgent items found in the available records.</p>
            )}
            {items.slice(0, 6).map((a) => (
              <button className="row" key={a.id} onClick={() => go(a.page)}>
                <span>
                  <b>{a.title}</b>
                  <small>
                    {a.when} · {a.reason}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
            <p>
              Documented recoveries need a posted credit. A calendar reminder or
              a closed scenario cannot add money.
            </p>
            <button onClick={bank}>
              <Landmark />
              Bank monitoring
            </button>
          </section>
          <section className="panel">
            <div className="eyebrow">
              <CalendarCheck /> Monthly check
            </div>
            <h3>Update the evidence</h3>
            <p>
              Import the latest statement, review unclassified items, then
              confirm dates in Wallet. Your case queue updates automatically.
            </p>
            <button onClick={() => go(2)}>
              Review activity <ArrowRight />
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

export function AlertBell({
  w,
  onOpen,
  checking,
  bank,
}: {
  w: Wallet;
  onOpen: () => void;
  checking: number;
  bank: () => void;
}) {
  const [enabled, set] = useState(false),
    [error, message] = useState(""),
    [time, tick] = useState(0);
  const sent = useRef(new Set<string>());
  const queue = useMemo(() => alerts(w), [w, time]);
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!enabled || w.demo) return;
    const fresh = [
      ...queue.map((x) => x.id + x.when),
      ...(checking ? ["bank" + checking] : []),
    ].filter((x) => !sent.current.has(x));
    if (!fresh.length) return;
    try {
      new Notification("CardGuard review", {
        body: "Open CardGuard for your private updates.",
        tag: "cardguard",
      });
      fresh.forEach((k) => sent.current.add(k));
    } catch {
      set(false);
      message("Browser alerts unavailable. In-app reminders remain on.");
    }
  }, [queue, enabled, w.demo, checking]);
  return (
    <div className="alertbar">
      <button className="link" onClick={onOpen}>
        <Bell /> {queue.length} {queue.length === 1 ? "alert" : "alerts"} ·
        Review
      </button>
      {!!checking && (
        <button className="link" onClick={bank}>
          Bank updates
        </button>
      )}
      {!w.demo && (
        <button
          className="link"
          onClick={async () => {
            if (enabled) {
              set(false);
              return;
            }
            if (
              !("Notification" in window) ||
              (await Notification.requestPermission().catch(() => "denied")) !==
                "granted"
            ) {
              message(
                "Browser alerts unavailable. In-app reminders remain on.",
              );
              return;
            }
            message("");
            set(true);
          }}
        >
          {enabled ? "Stop browser alerts" : "Enable alerts while open"}
        </button>
      )}
      {error && <small role="status">{error}</small>}
    </div>
  );
}
