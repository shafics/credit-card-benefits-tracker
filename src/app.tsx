import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers3,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
  Check,
  Plus,
  FileUp,
  LockKeyhole,
  History,
  CalendarDays,
  ShieldCheck,
  X,
  WalletCards,
  ReceiptText,
  Undo2,
  FileCheck2,
  BookOpen,
  Menu,
  ChartNoAxesCombined,
  CircleCheck,
  ScanLine,
  Info,
  Download,
  Wifi,
} from "lucide-react";
import {
  audit,
  bucket,
  limit,
  packet,
  period,
  products,
  rules,
  blank,
  localDay,
  plus,
  usd,
  cents,
  schema,
  type Wallet,
  type Case,
  type Entry,
  type Rule,
  type Account,
} from "./engine";
import { encode, demo, html, summary, ics } from "./io";
import {
  CardForm,
  BenefitForm,
  EntryForm,
  Vault,
  Importer,
  Form,
  Field,
  Select,
  save,
  id,
} from "./forms";
import "./style.css";
import "./guard.css";
import { Cloud, ScanText, BadgeDollarSign } from "lucide-react";
import { RecoveryView, AlertBell } from "./review";
import { Documents } from "./documents";
import { Connect, initialTab, type Tab } from "./connect";
import { api, type Profile, type Session } from "./network";
import { Welcome, Casebook, Planner, fromPurchase, type Focus } from "./whatif";
import { tools } from "./decisions";
import { FolderOpen, SlidersHorizontal } from "lucide-react";
const repo = "https://github.com/shafics/credit-card-benefits-tracker";
const pages = [
  "Today",
  "Wallet",
  "Activity",
  "Renewal",
  "Privacy",
  "What if",
  "Cases",
  "Connect",
  "Recovery",
  "Documents",
];
const navIcons = [
  Layers3,
  WalletCards,
  History,
  ChartNoAxesCombined,
  ShieldCheck,
  SlidersHorizontal,
  FolderOpen,
  Cloud,
  BadgeDollarSign,
  ScanText,
];
function Logo() {
  return (
    <span className="logo">
      <span>
        <Layers3 size={21} />
      </span>
      depthfirst<span className="dot">.</span>
      <em>CardGuard</em>
    </span>
  );
}
function Modal({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog aria-labelledby="modal" ref={ref} onCancel={close}>
      <div className="between">
        <h2 id="modal">{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Source({ r, asOf }: { r: Rule; asOf: string }) {
  return (
    <>
      <p>{r.note}</p>
      {r.url ? (
        <small>
          <a href={r.url} target="_blank" rel="noreferrer">
            Issuer terms ↗
          </a>{" "}
          · Checked {r.checked} · v{r.version}{" "}
          {asOf > plus(r.checked, 90)
            ? "· Recheck terms before relying on this benefit."
            : ""}
        </small>
      ) : (
        <small>Local rule · confirm details with your issuer.</small>
      )}
    </>
  );
}
function DemoPlan({ c, set }: { c: Case; set: (v: number) => void }) {
  return (
    <section className="panel dark">
      <div className="eyebrow">THE DINNER TEST</div>
      <h2>
        {usd(c.net)} back. {usd(c.saved!)} saved.
      </h2>
      <p>
        Two cardholders spent{" "}
        {c.events
          .filter((e) => e.type === "purchase")
          .map((e) => usd(e.amount))
          .join(" + ")}
        . One shared credit left {usd(c.paid)} out of pocket.
      </p>
      <label>
        What would dinner normally cost? <strong>{usd(c.baseline!)}</strong>
        <input
          type="range"
          min="0"
          max="130"
          step="1"
          value={c.baseline! / 100}
          onChange={(e) => set(+e.target.value * 100)}
        />
      </label>
      <div className="between">
        <small>$0</small>
        <small>$130</small>
      </div>
      <div className="math">
        {usd(c.baseline!)} planned − {usd(c.paid)} paid = {usd(c.saved!)}
      </div>
    </section>
  );
}
function Compare({ total }: { total: number }) {
  let [v, V] = useState(["", "", "", "", "", ""]);
  let a = v.map((s) => {
    try {
      return cents(s);
    } catch {
      return NaN;
    }
  });
  return (
    <div className="grid">
      <section className="panel">
        <h2>Next 12 months</h2>
        <p>
          Enter realistic annual savings after extra spending. Exclude one-time
          bonuses and perks you would skip.
        </p>
        {["Current card", "Lower-fee alternative", "Rest of wallet"].map(
          (k, i) => (
            <div key={k}>
              <h3>{k}</h3>
              <div className="pair">
                {["Savings", "Annual fees"].map((s, j) => (
                  <label key={s}>
                    {s} ($)
                    <input
                      inputMode="decimal"
                      value={v[i * 2 + j]}
                      onChange={(e) =>
                        V(
                          v.map((z, n) =>
                            n === i * 2 + j ? e.target.value : z,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          ),
        )}
      </section>
      <section className="panel">
        <div className="eyebrow">RENEWAL WORKSHEET</div>
        <h2>How much would you keep?</h2>
        {["Keep", "Switch", "Use remaining cards"].map((t, i) => (
          <p className="between" key={t}>
            {t}
            <b>
              {isNaN(a[2 * i] - a[2 * i + 1])
                ? "Enter both amounts"
                : usd(a[2 * i] - a[2 * i + 1])}
            </b>
          </p>
        ))}
        {a.every(Number.isFinite) && (
          <p className="callout">
            Keeping this card changes projected savings by{" "}
            {usd(a[0] - a[1] - Math.max(a[2] - a[3], a[4] - a[5]))} versus your
            best alternative. Break-even savings are{" "}
            {usd(a[1] + Math.max(a[2] - a[3], a[4] - a[5]))}.
          </p>
        )}
        <p>
          Known value across your recorded activity so far is {usd(total)} after
          recorded fees. A partial year can be misleading. Confirm fees,
          coverage and points retention before changing accounts.
        </p>
        <h3>Portal or direct?</h3>
        <p>
          Compare equivalent trips including taxes, cancellation terms and party
          size.
        </p>
        <Portal />
      </section>
    </div>
  );
}
function Portal() {
  const [r, R] = useState("");
  return (
    <Form
      submit="Compare prices"
      apply={(v) => {
        let pay = Math.max(0, cents(v.portal) - cents(v.discount));
        R(
          "Portal total " +
            usd(pay) +
            " · difference in your favor " +
            usd(cents(v.direct) - pay),
        );
      }}
    >
      <Field k="portal" label="Portal before credit ($)" req />
      <Field k="discount" label="Eligible credit ($)" req />
      <Field k="direct" label="Direct all-in price ($)" req />
      <b role="status">{r}</b>
    </Form>
  );
}
type D = {
  name: string;
  a?: Account;
  r?: Rule;
  e?: Entry;
  init?: Partial<Entry>;
  c?: Case;
  after?: boolean;
};
function AccountValue({ a, w }: { a: Account; w: Wallet }) {
  const yr = period(
    { ...a.rules[0], period: "anniversary", start: undefined },
    w.asOf,
    a.anchor,
  );
  const sub = {
    ...w,
    accounts: [a],
    events: w.events.filter((e) => e.account === a.id),
  };
  const { list } = audit(sub);
  const included = list.filter((c) => !yr || c.date >= yr.start);
  const fee = sub.events
    .filter((e) => e.date <= w.asOf && (!yr || e.date >= yr.start))
    .reduce(
      (s, e) =>
        s +
        (e.type === "fee" ? e.amount : e.type === "fee refund" ? -e.amount : 0),
      0,
    );
  const known = included.filter((c) => c.saved !== undefined);
  return (
    <p className="callout">
      {yr ? "Ownership year from " + yr.start : "All recorded periods"} · Fees{" "}
      {usd(fee)} ·{" "}
      {known.length
        ? usd(known.reduce((s, c) => s + c.saved!, 0) - fee) +
          " after fees from " +
          known.length +
          " valued groups"
        : "Add planned costs to estimate savings"}
      . Check incomplete periods.
    </p>
  );
}
function MessageEditor({
  c,
  onCopy,
}: {
  c: Case;
  onCopy: (s: string) => void;
}) {
  const [v, V] = useState(packet(c));
  return (
    <>
      <label>
        Review before sharing
        <textarea rows={12} value={v} onChange={(e) => V(e.target.value)} />
      </label>
      <div className="line">
        <button
          onClick={() =>
            save(
              '<!doctype html><meta charset="utf-8"><title>Credit review</title><pre style="white-space:pre-wrap;font:15px system-ui">' +
                encode(v) +
                "</pre>",
              "follow-up.html",
            )
          }
        >
          Download packet
        </button>
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(v)
              .then(() => onCopy("Copied"))
              .catch(() => onCopy("Select the text above to copy."))
          }
        >
          Copy text
        </button>
      </div>
    </>
  );
}
function App() {
  const [tab, chooseTab] = useState<Tab>(initialTab || "plans"),
    [session, connect] = useState<Session>();
  const epoch = useRef(0),
    now = epoch.current;
  const [w, W] = useState<Wallet>(() =>
      ["#demo", "#recovery-demo"].includes(location.hash) ? demo() : blank(),
    ),
    [focus, focusOn] = useState<Focus>(() => ({
      key: location.hash.slice(1) || "all",
    })),
    [turn, move] = useState(0),
    [page, P] = useState(() =>
      location.hash === "#documents"
        ? 9
        : ["#recovery", "#recovery-demo"].includes(location.hash)
          ? 8
          : initialTab
            ? 7
            : location.hash === "#renewal"
              ? 3
              : location.hash === "#cases"
                ? 6
                : tools.some((t) => t.id === location.hash.slice(1)) ||
                    location.hash === "#directory"
                  ? 5
                  : 0,
    ),
    [modal, M] = useState<D>(),
    [message, msg] = useState(""),
    [undo, U] = useState<Wallet[]>([]),
    [filter, F] = useState("All"),
    [shown, S] = useState(20);
  const { list, totals: t, spent, reserved } = useMemo(() => audit(w), [w]);
  useEffect(() => {
    if (!session?.info.watch?.enabled) return;
    let live = true;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const info = await api<Profile>("info", { auth: session.auth });
        if (live)
          connect((cur) => (cur === session ? { ...session, info } : cur));
      } catch {
        /* A manual refresh shows provider errors without discarding the local wallet. */
      }
    }, 300000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [session]);
  const home = !w.accounts.length && !page;
  const dialog = (name: string, opts: Partial<D> = {}) => {
    msg("");
    M({ name, ...opts });
  };
  const close = () => {
    M(undefined);
    msg("");
  };
  const go = (p: number) => {
    epoch.current++;
    P(p);
    close();
    window.scrollTo(0, 0);
  };
  function access(t: Tab) {
    chooseTab(t);
    go(7);
  }
  function launch(f: Focus) {
    focusOn(f);
    move((n) => n + 1);
    go(5);
  }
  function exploreRecovery() {
    if (w.accounts.length || w.scenarios?.length || session || undo.length) {
      window.open(location.pathname + "#recovery-demo", "_blank", "noopener");
      return;
    }
    replace(demo());
    go(8);
    history.replaceState(null, "", location.pathname + "#recovery-demo");
  }
  function replace(n: Wallet) {
    connect(undefined);
    W(n);
    focusOn({ key: "all" });
    move((v) => v + 1);
    go(n.scenarios?.length ? 6 : 0);
    U([]);
    F("All");
    S(20);
    history.replaceState(null, "", location.pathname + (n.demo ? "#demo" : ""));
  }
  function commit(n: Wallet, text: string) {
    const result = schema.safeParse({
      ...n,
      changes: [...n.changes, text].slice(-100),
    });
    if (!result.success) {
      msg(
        "Check the dates, holder names and benefits. Avoid account numbers and keep existing aliases for recorded activity.",
      );
      return;
    }
    U([...undo.slice(-8), w]);
    W(result.data);
    if (modal?.after) {
      go(2);
      dialog("Import statement");
    } else {
      if (n.accounts.length && !w.accounts.length && page !== 9) go(1);
      else close();
      msg(text);
    }
  }
  const props = { w, commit, fail: msg };
  function changeAccount(a: Account, patch: Partial<Account>) {
    commit(
      {
        ...w,
        accounts: w.accounts.map((b) =>
          b.id === a.id ? { ...a, ...patch } : b,
        ),
      },
      "Updated account",
    );
  }
  const add = (after = false) => dialog("Add card", { after });
  const upload = () =>
    w.accounts.length ? dialog("Import statement") : add(true);
  const entry = (i?: Partial<Entry>) =>
    w.accounts.length ? dialog("Record activity", { init: i }) : add();
  const open = (c: Case) => dialog("Benefit details", { c });
  const download = (key: string, date: string) =>
    save(ics(key, date), "check-benefit.ics");
  const relevant = list
    .filter(
      (c) =>
        c.check ||
        c.flag ||
        [
          "Check statement",
          "Check eligibility",
          "Check posting window",
          "Issued",
          "Partly redeemed",
        ].includes(c.status),
    )
    .filter((c) => !c.r.snooze || c.r.snooze <= w.asOf)
    .sort((a, b) => b.check - a.check);
  const dinner = list.find(
    (c) =>
      w.demo &&
      c.r.id === "dining" &&
      c.saved !== undefined &&
      c.events.some((e) => e.id === c.events[0].id && e.type === "purchase"),
  );
  const actions = w.accounts
    .flatMap((a) =>
      a.rules.map((r) => {
        let d = period(r, w.asOf, a.anchor)?.end;
        return {
          a,
          r,
          d: r.until && (!d || r.until < d) ? r.until : d,
          left: limit(r, w.asOf) - (reserved.get(bucket(a, r, w.asOf)) || 0),
        };
      }),
    )
    .filter(
      ({ r, left, d }) =>
        d &&
        d >= w.asOf &&
        d <= plus(w.asOf, 31) &&
        (!r.start || r.start <= w.asOf) &&
        (!r.snooze || r.snooze <= w.asOf) &&
        (left > 0 || r.kind === "certificate") &&
        !relevant.some((c) => c.r === r) &&
        !list.some(
          (c) => c.r === r && c.status === "Redeemed" && c.window?.end === d,
        ),
    )
    .sort(
      (a, b) =>
        Number(b.r.kind === "certificate") -
          Number(a.r.kind === "certificate") || a.d!.localeCompare(b.d!),
    );
  const filtered = [...w.events]
    .reverse()
    .filter((e) => filter === "All" || filter === e.type);
  const guide = (name: string) => dialog(name);
  const act = (a: Account, r: Rule) => dialog("Benefit settings", { a, r });
  const summaryLine = (c: Case) => (
    <button className="row" key={c.key} onClick={() => open(c)}>
      <span>
        <b>{c.r.title}</b>
        <small>
          {c.a.alias} · {c.date} · {c.group.slice(0, 22)}
        </small>
      </span>
      <span>
        <b>
          {c.check
            ? usd(c.check) + " to check"
            : c.net
              ? usd(c.net) + " net"
              : ""}
        </b>
        <small>{c.status}</small>
      </span>
      <ChevronRight />
    </button>
  );
  const notice = message && (
    <p className="notice" role="status">
      {message}
    </p>
  );
  const ma = modal?.a,
    mc = modal?.c;
  return (
    <>
      <header>
        <div className="wrap">
          <button
            aria-label="depthfirst. CardGuard home"
            className="bare"
            onClick={() => go(0)}
          >
            <Logo />
          </button>
          <nav aria-label="Workspace">
            {[0, 1, 2, 5, 6, 8, 9, 3, 7, 4].map((i) => {
              const s = pages[i];
              let Icon = navIcons[i];
              return (
                <button
                  key={s}
                  className={i === 7 ? "access" : undefined}
                  aria-current={i === page ? "page" : undefined}
                  onClick={() => (i === 5 ? launch({ key: "all" }) : go(i))}
                >
                  <Icon />
                  {s}
                </button>
              );
            })}
          </nav>
          <a className="git" href={repo} rel="noreferrer" target="_blank">
            GitHub <ArrowUpRight />
          </a>
        </div>
      </header>
      <main className="wrap">
        {(w.accounts.length > 0 ||
          !!w.scenarios?.length ||
          undo.length > 0) && (
          <div className="between strip">
            <div className="line">
              <b>{w.demo ? "Example data" : "Private session"}</b>
              <button className="link" onClick={() => dialog("Reporting date")}>
                <CalendarDays />
                {w.asOf}
              </button>
            </div>
            <div className="line">
              {!!undo.length && (
                <button
                  className="link"
                  onClick={() => {
                    W(undo.at(-1)!);
                    U(undo.slice(0, -1));
                    msg("Last change undone");
                  }}
                >
                  <Undo2 />
                  Undo
                </button>
              )}
              {w.demo ? (
                <>
                  <button className="link" onClick={() => replace(demo())}>
                    Reset example
                  </button>
                  <button onClick={() => replace(blank())}>Exit example</button>
                </>
              ) : (
                <button onClick={() => dialog("Backup and restore")}>
                  Save backup
                </button>
              )}
            </div>
          </div>
        )}
        {!modal && notice}
        {(!!w.accounts.length || !!w.scenarios?.length || !!session) && (
          <AlertBell
            key={w.demo ? "sample" : "real"}
            w={w}
            checking={
              session?.info.watch?.changed ? session.info.watch.checked : 0
            }
            onOpen={() => go(8)}
            bank={() => access("bank")}
          />
        )}
        {home ? (
          <Welcome
            exploreRecovery={exploreRecovery}
            documents={() => go(9)}
            openTools={access}
            launch={launch}
            restore={() => dialog("Backup and restore")}
            start={() => add()}
            show={() =>
              w.scenarios?.length || session
                ? window.open(location.pathname + "#demo", "_blank", "noopener")
                : replace(demo())
            }
            upload={upload}
          />
        ) : (
          <>
            <div className="between title">
              <h1>{page === 0 ? "Your benefits today" : pages[page]}</h1>
              <div className="line">
                {page === 1 && (
                  <button className="primary" onClick={() => add()}>
                    <Plus />
                    Add card
                  </button>
                )}
                {page < 3 && page !== 1 && (
                  <>
                    <button onClick={upload}>
                      <FileUp />
                      Import CSV
                    </button>
                    <button className="primary" onClick={() => entry()}>
                      <Plus />
                      Record activity
                    </button>
                  </>
                )}
              </div>
            </div>
            {page === 8 && (
              <RecoveryView
                w={w}
                commit={commit}
                open={open}
                go={go}
                start={exploreRecovery}
                bank={() => access("bank")}
              />
            )}
            {page === 9 && (
              <Documents
                w={w}
                commit={commit}
                add={() => add()}
                go={go}
                launch={launch}
              />
            )}
            {page === 0 && (
              <>
                {w.scenarios
                  ?.filter(
                    (x) => x.state !== "Resolved" && x.due && x.due <= w.asOf,
                  )
                  .slice(0, 1)
                  .map((x) => (
                    <button
                      key={x.id}
                      className="row promptrow"
                      onClick={() => go(6)}
                    >
                      Review · {x.title}
                      <span>
                        {x.due} · {w.zone}
                      </span>
                      <ChevronRight />
                    </button>
                  ))}

                <section className="metrics">
                  {[
                    ["Net credits", t.net],
                    ["Estimated savings", t.saved],
                    ["After fees", t.after],
                    ["Worth checking", t.check],
                  ].map(([s, n]) => (
                    <button
                      key={s}
                      onClick={() => dialog("How we calculated this")}
                    >
                      <span>
                        {s}
                        <Info />
                      </span>
                      <strong>{usd(+n)}</strong>
                    </button>
                  ))}
                </section>
                <p className="muted">
                  Through {w.asOf} · All recorded periods · {usd(t.posted)}{" "}
                  statement + {usd(t.manual)} manual · {t.unknown} purchases
                  without a reliable savings estimate · {t.review} to review
                </p>
                <div className="grid">
                  <section className="panel">
                    <div className="eyebrow">NEXT ACTIONS</div>
                    <h2>Check these first</h2>
                    {relevant.slice(0, 3).map(summaryLine)}
                    {actions
                      .slice(0, Math.max(0, 3 - relevant.length))
                      .map(({ a, r, d, left }) => (
                        <button
                          key={a.id + r.id}
                          className="row"
                          onClick={() => act(a, r)}
                        >
                          <span>
                            <b>{r.title}</b>
                            <small>
                              {a.alias} · By {d}
                            </small>
                          </span>
                          <span>
                            {r.kind === "certificate"
                              ? "Check if issued"
                              : w.demo && r.id === "shop"
                                ? "Skip · costs $30"
                                : usd(left) + " possible"}
                            <small>
                              {r.kind === "certificate"
                                ? "Verify redemption"
                                : "Only for planned spend"}
                            </small>
                          </span>
                          <ChevronRight />
                        </button>
                      ))}
                    {!relevant.length && !actions.length && (
                      <p>
                        No immediate cases in recorded activity. Add evidence or
                        check the next reset in Wallet.
                      </p>
                    )}
                    {w.demo && (
                      <p className="callout">
                        Skip the $70 shopping offer. Spending $100 on something
                        you didn’t plan to buy costs you $30.
                      </p>
                    )}
                    <button className="link" onClick={() => go(2)}>
                      Review activity <ArrowRight />
                    </button>
                  </section>
                  {dinner ? (
                    <DemoPlan
                      c={dinner}
                      set={(v) =>
                        commit(
                          {
                            ...w,
                            events: w.events.map((x) =>
                              x ===
                              dinner.events.find(
                                (e) => e.baseline !== undefined,
                              )
                                ? { ...x, baseline: v }
                                : x,
                            ),
                          },
                          "Dinner plan updated",
                        )
                      }
                    />
                  ) : (
                    <section className="panel dark">
                      <div className="eyebrow">SAVINGS REVIEW</div>
                      <h2>{usd(t.saved)} before fees</h2>
                      <p>
                        We compare what you normally pay with what you actually
                        spent after credits. Add the alternative once per group
                        to improve this estimate.
                      </p>
                      <button onClick={() => go(3)}>
                        Review renewal <ArrowRight />
                      </button>
                    </section>
                  )}
                </div>
                <section className="panel section">
                  <h2>Credit trail</h2>
                  {list.slice(0, 15).map(summaryLine)}
                  {!list.length && (
                    <p>
                      Record a purchase and the matching statement credit in one
                      group to see the trail.
                    </p>
                  )}
                  <button className="link" onClick={() => go(2)}>
                    All activity <ChevronRight />
                  </button>
                </section>
              </>
            )}
            {page === 1 && (
              <>
                {!w.accounts.length && (
                  <p>
                    Use a nickname for your first account. No banking
                    credentials needed.
                  </p>
                )}
                {w.accounts.map((a) => (
                  <section className="panel section" key={a.id}>
                    <div className="between">
                      <div>
                        <div className="eyebrow">{a.product}</div>
                        <h2>{a.alias}</h2>
                        <p>
                          {a.holders.join(" + ")} · Statements {a.from || "—"}{" "}
                          through {a.to || "—"}
                        </p>
                      </div>
                      <div className="line">
                        <button
                          onClick={() => dialog("Account details", { a })}
                        >
                          Edit coverage
                        </button>
                        <button onClick={() => dialog("New benefit", { a })}>
                          + Custom benefit
                        </button>
                      </div>
                    </div>
                    <AccountValue a={a} w={w} />
                    {a.rules.map((r) => {
                      let b = bucket(a, r, w.asOf),
                        w1 = period(r, w.asOf, a.anchor),
                        max = limit(r, w.asOf),
                        used = spent.get(b) || 0,
                        res = reserved.get(b) || 0;
                      return (
                        <details key={r.id}>
                          <summary>
                            {r.title} · {r.period}{" "}
                            {r.until && r.until < w.asOf
                              ? " · Expired"
                              : max
                                ? " · " +
                                  usd(Math.max(0, max - res)) +
                                  " of " +
                                  usd(max) +
                                  " uncommitted"
                                : ""}
                          </summary>
                          <Source r={r} asOf={w.asOf} />
                          <p>
                            {r.kind} · {r.owner || "Account-wide"} ·{" "}
                            {r.active
                              ? "Activated " + r.active
                              : "Confirm enrollment if required"}{" "}
                            ·{" "}
                            {w1 ? "Period ends " + w1.end : "Check reset date"}
                            {r.threshold
                              ? " · Minimum " +
                                usd(r.threshold) +
                                (r.thresholdMode === "single"
                                  ? " on one charge"
                                  : " combined per group")
                              : ""}
                            {r.days
                              ? " · " +
                                r.days +
                                " days from " +
                                (r.lagAnchor === "expiry"
                                  ? r.until || "unknown expiry"
                                  : "last purchase")
                              : ""}
                          </p>
                          {!!max && (
                            <p>
                              Used {usd(used)} · Reserved or awaiting
                              confirmation {usd(Math.max(0, res - used))}.
                              Verify availability with your issuer.
                            </p>
                          )}
                          <div className="line">
                            <button onClick={() => act(a, r)}>Settings</button>
                            <button
                              onClick={() =>
                                entry({
                                  account: a.id,
                                  rule: r.id,
                                  type:
                                    r.kind === "certificate"
                                      ? "issued"
                                      : "purchase",
                                })
                              }
                            >
                              Record
                            </button>
                            {w1 && (
                              <button
                                onClick={() => download(r.id + a.id, w1.end)}
                              >
                                <CalendarDays />
                                Save reminder
                              </button>
                            )}
                          </div>
                        </details>
                      );
                    })}
                  </section>
                ))}
              </>
            )}
            {page === 2 && (
              <>
                <section className="panel">
                  <div className="between">
                    <h2>{filtered.length} entries</h2>
                    <div className="line">
                      <Select
                        k="filter"
                        label="Show"
                        d={filter}
                        items={[
                          "All",
                          ...[
                            "review",
                            "purchase",
                            "credit",
                            "refund",
                            "reversal",
                            "fee",
                            "fee refund",
                            "issued",
                            "redeemed",
                            "ignored",
                          ],
                        ]}
                        on={F}
                      />
                      <button
                        onClick={() => save(summary(list), "summary.csv")}
                      >
                        Redacted CSV
                      </button>
                    </div>
                  </div>
                  <p>
                    Match CSV row numbers to the original file. Descriptions are
                    discarded. Choose a row to link it to a group, split a
                    payment, or mark it ignored. Future entries do not affect
                    current totals.
                  </p>
                  {filtered.slice(0, shown).map((e) => {
                    let a = w.accounts.find((a) => a.id === e.account)!,
                      r = a.rules.find((r) => r.id === e.rule);
                    return (
                      <button
                        className="row"
                        key={e.id}
                        onClick={() => dialog("Edit activity", { e })}
                      >
                        <span>
                          <b>
                            {e.type} · {r?.title || a.alias}
                          </b>
                          <small>
                            {e.date} · {e.holder} · {e.group || "Unlinked"}
                            {e.row ? " · CSV row " + e.row : ""}
                            {e.type === "review" && e.direction
                              ? " · " +
                                (e.direction === "in" ? "incoming" : "outgoing")
                              : ""}
                          </small>
                        </span>
                        <span>
                          {r &&
                          ["points", "rate", "access", "visit"].includes(r.kind)
                            ? e.amount / 100 + " units"
                            : usd(e.amount)}
                          <small>{e.source}</small>
                        </span>
                        <ChevronRight />
                      </button>
                    );
                  })}
                  {shown < filtered.length && (
                    <button onClick={() => S(shown + 50)}>Show more</button>
                  )}
                  <details>
                    <summary>Recent corrections and imports</summary>
                    {w.changes.map((v, i) => (
                      <p key={i}>
                        {i + 1}. {v}
                      </p>
                    ))}
                  </details>
                </section>
                <section className="panel section">
                  <h2>Reconciled groups</h2>
                  {list.slice(0, shown).map(summaryLine)}
                </section>
              </>
            )}
            {page === 5 && (
              <Planner
                focus={focus}
                key={turn}
                w={w}
                launch={launch}
                saveCase={(item) => {
                  if (
                    (w.scenarios?.length || 0) >= 100 &&
                    !w.scenarios?.some((s) => s.id === item.id)
                  ) {
                    msg("Remove an older case before adding more.");
                    return;
                  }
                  const next = {
                    ...w,
                    scenarios: [
                      item,
                      ...(w.scenarios || []).filter((s) => s.id !== item.id),
                    ],
                  };
                  if (!schema.safeParse(next).success) {
                    msg("Please check your inputs and use a short nickname.");
                    return;
                  }
                  go(6);
                  commit(
                    next,
                    "Case saved locally. Save a backup before closing.",
                  );
                }}
              />
            )}
            {page === 6 && (
              <Casebook
                w={w}
                launch={launch}
                list={list}
                open={open}
                update={(items) =>
                  commit({ ...w, scenarios: items }, "Casebook updated")
                }
              />
            )}
            {page === 3 && <Compare total={t.after} />}
            {page === 7 && (
              <Connect
                tab={tab}
                open={access}
                session={session}
                set={(v) => {
                  if (epoch.current === now) connect(v);
                }}
                w={w}
                enter={(wallet) => {
                  W(wallet);
                  U([]);
                  F("All");
                  S(20);
                  focusOn({ key: "all" });
                  move((v) => v + 1);
                }}
                commit={commit}
                activity={() => {
                  F("All");
                  S(20);
                  go(2);
                }}
              />
            )}
            {page === 4 && (
              <div className="grid">
                <section className="panel">
                  <h2>Local by default</h2>
                  <p>
                    This tab holds your wallet until you refresh or close it.
                    Back up first. Optional cloud sync sends an encrypted copy.
                    A bank link lets the server read SimpleFIN data on request.
                    With separate consent, daily monitoring stores a
                    server-readable encrypted feed. The shared Family plan and
                    merchant reports are outside your encrypted wallet.
                    Documents stay in this tab unless you add selected rows and
                    upload the wallet. Live lists send only the program name.
                    Hosting providers can see normal request metadata.
                  </p>
                  <p>
                    Clearing removes this tab’s wallet, undo history and
                    connection key. Keep your private key. Use Connect → Cloud
                    sync to delete online data separately. Revoke bank access at
                    SimpleFIN.
                  </p>
                  <button onClick={() => dialog("Clear workspace")}>
                    Clear workspace
                  </button>
                </section>
                <section className="panel">
                  <h2>Take your wallet with you</h2>
                  <button
                    className="primary"
                    onClick={() => dialog("Backup and restore")}
                  >
                    Backup and restore
                  </button>
                  <p>
                    Each month, restore your backup, import new statements,
                    confirm dates, review open credits and save a new backup.
                    Calendar files are snapshots.
                  </p>
                  <a href={repo + "/releases/latest"}>
                    Offline app, CLI and skill ↗
                  </a>
                </section>
              </div>
            )}
          </>
        )}
        <footer>
          <div className="line">
            {[
              "Check a delayed credit",
              "December checklist",
              "Issuer sources",
            ].map((k) => (
              <button key={k} className="link" onClick={() => guide(k)}>
                {k}
              </button>
            ))}
            <button
              className="link"
              onClick={() => dialog("Backup and restore")}
            >
              Restore backup
            </button>
          </div>
          <small>
            DepthFirst · US consumer cards · Independent estimates. Verify
            issuer terms.
          </small>
        </footer>
      </main>
      {modal && (
        <Modal title={modal.name} close={close} key={modal.name}>
          {notice}
          {["Add card", "Account details"].includes(modal.name) && (
            <CardForm {...props} a={ma} after={modal.after} />
          )}
          {ma && ["New benefit", "Benefit settings"].includes(modal.name) && (
            <>
              <BenefitForm {...props} a={ma} r={modal.r} />
              {modal.r && (
                <div className="line">
                  <button
                    onClick={() =>
                      entry({
                        account: ma.id,
                        rule: modal.r!.id,
                        type:
                          modal.r!.kind === "certificate"
                            ? "redeemed"
                            : "purchase",
                      })
                    }
                  >
                    Record use
                  </button>
                  <button
                    onClick={() =>
                      changeAccount(ma, {
                        rules: ma.rules.map((x) =>
                          x === modal.r ? { ...x, snooze: plus(w.asOf, 7) } : x,
                        ),
                      })
                    }
                  >
                    Skip for 7 days
                  </button>
                </div>
              )}
            </>
          )}
          {["Record activity", "Edit activity", "Split entry"].includes(
            modal.name,
          ) && (
            <>
              <EntryForm
                {...props}
                old={modal.e}
                init={modal.init}
                split={modal.name === "Split entry"}
              />
              {modal.name === "Edit activity" && (
                <button onClick={() => dialog("Split entry", { e: modal.e })}>
                  Split entry
                </button>
              )}
            </>
          )}
          {modal.name === "Import statement" && <Importer {...props} />}
          {modal.name === "Backup and restore" && (
            <Vault w={w} replace={replace} fail={msg} />
          )}
          {modal.name === "Clear workspace" && (
            <>
              <p>Unsaved entries will be lost.</p>
              <button onClick={() => replace(blank())}>Confirm clear</button>
            </>
          )}
          {modal.name === "Reporting date" && (
            <Form
              apply={(v) =>
                commit({ ...w, asOf: v.date, zone: v.zone }, "Date updated")
              }
            >
              <Field label="As of" k="date" type="date" d={w.asOf} req />
              <Field k="zone" label="Time zone" d={w.zone} req />
            </Form>
          )}
          {modal.name === "How we calculated this" && (
            <>
              <h3>Recorded credits</h3>
              <p>
                {usd(t.gross)} gross − {usd(t.reversed)} reversed = {usd(t.net)}{" "}
                net.
              </p>
              <h3>Estimated household savings</h3>
              <p>
                Within comparable groups, subtract {usd(t.extra)} in additional
                spending from retained credits. Known savings {usd(t.saved)} −{" "}
                {usd(t.fee)} in fees = {usd(t.after)}.
              </p>
              <p>
                Unknown baselines and flagged groups are excluded from savings.
                No value is assigned to unused perks. The {usd(t.check)} to
                check is excluded.
              </p>
              {list.slice(0, 20).map(summaryLine)}
            </>
          )}
          {mc && (
            <>
              <h3>
                {mc.r.title} · {mc.status}
              </h3>
              <Source r={mc.r} asOf={w.asOf} />
              {mc.events.map((e) => (
                <button
                  className="row"
                  key={e.id}
                  onClick={() => dialog("Edit activity", { e })}
                >
                  <span>
                    {e.date} · {e.holder}
                    <small>
                      {e.type} · {e.source}
                    </small>
                  </span>
                  <b>
                    {["points", "rate", "access", "visit"].includes(mc.r.kind)
                      ? e.amount / 100 + " units"
                      : usd(e.amount)}
                  </b>
                  <ChevronRight />
                </button>
              ))}
              {mc.parts.length > 1 && (
                <p>
                  Shared allocation by purchase ·{" "}
                  {mc.parts.map((n) => usd(n)).join(" + ")}
                </p>
              )}
              <p>
                Expected {usd(mc.expected)} · Linked {usd(mc.net)} · Savings{" "}
                {mc.saved === undefined ? "unknown" : usd(mc.saved)}.
              </p>
              {mc.events.some((e) => e.type === "purchase") && (
                <div className="line">
                  <button onClick={() => launch(fromPurchase(mc, "refund"))}>
                    Simulate return
                  </button>
                  <button onClick={() => launch(fromPurchase(mc, "rebook"))}>
                    Compare rebooking
                  </button>
                </div>
              )}
              {mc.due && (
                <p>
                  Check after {mc.due}. Resolve unclassified entries before
                  follow-up. Statement coverage runs through{" "}
                  {mc.a.to || "an unknown date"}.
                </p>
              )}
              {mc.status === "Check statement" && (
                <button onClick={() => dialog("Account details", { a: mc.a })}>
                  Update coverage
                </button>
              )}
              <div className="line">
                <button
                  className="primary"
                  onClick={() =>
                    entry({
                      account: mc.a.id,
                      rule: mc.r.id,
                      group: mc.group,
                      type: ["issued", "redeemed"].includes(mc.events[0].type)
                        ? "redeemed"
                        : "credit",
                      amount: mc.check || undefined,
                    })
                  }
                >
                  Record resolution
                </button>
                {!!mc.check && (
                  <button onClick={() => go(8)}>Track in Recovery</button>
                )}
                <button
                  onClick={() =>
                    download(
                      mc.events[0].id,
                      plus(mc.due && mc.due > w.asOf ? mc.due : w.asOf, 1),
                    )
                  }
                >
                  Save reminder
                </button>
              </div>
              <details open={mc.check > 0}>
                <summary>Follow-up packet</summary>
                <MessageEditor c={mc} onCopy={msg} />
              </details>
            </>
          )}
          {modal.name === "Check a delayed credit" && (
            <>
              <p>
                1. Check enrollment, qualifying channel, transaction date and
                any shared cap in the issuer terms.
              </p>
              <p>
                2. Record the purchase and any partial postings under one group.
                Add refunds and reversals separately.
              </p>
              <p>
                3. Confirm the full waiting period and statement coverage in
                Wallet. If money is still missing, open the group and review the
                draft before contacting your issuer.
              </p>
            </>
          )}
          {modal.name === "December checklist" && (
            <>
              <p>
                Check for an already-issued Costco card certificate, unused
                portal balances, quarterly allowances and already-planned
                purchases. Verify your statement cycle before assuming December
                31 is the reset.
              </p>
              <Source
                asOf={w.asOf}
                r={rules.find((r) => r.title === "Card reward certificate")!}
              />
            </>
          )}
          {modal.name === "Issuer sources" &&
            products.map((p) => (
              <details key={p}>
                <summary>{p}</summary>
                {rules
                  .filter((r) => r.product === p)
                  .map((r) => (
                    <div key={r.id}>
                      <h3>{r.title}</h3>
                      <Source r={r} asOf={w.asOf} />
                    </div>
                  ))}
              </details>
            ))}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
