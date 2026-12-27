import { Outcomes } from "./outcomes";
import React, { useState } from "react";
import {
  Cloud,
  Landmark,
  Search,
  ArrowRight,
  ShieldCheck,
  Layers3,
  LockKeyhole,
  Download,
  Upload,
  KeyRound,
  RefreshCw,
  Unplug,
} from "lucide-react";
import { transactionClass, applyMatches, bankMatch } from "./recovery";
import { audit, type Wallet, usd } from "./engine";
import {
  api,
  authFor,
  makeKey,
  bankRows,
  pack,
  unpack,
  type Session,
  type Profile,
  type Feed,
  type Listing,
} from "./network";
import "./connect.css";
import { Family } from "./family";
import { Billing } from "./billing";
import { Users } from "lucide-react";

const tabs = ["plans", "verify", "bank", "sync", "family"] as const;
export type Tab = (typeof tabs)[number];
export const initialTab = tabs.find((t) => t === location.hash.slice(1));
const titles = ["Plans", "Merchants", "Bank feed", "Cloud sync", "Family"];
const icons = [Layers3, Search, Landmark, Cloud, Users];
export function Shortcuts({ open }: { open: (t: Tab) => void }) {
  return (
    <div className="launchers">
      {(["verify", "bank", "sync"] as const).map((key, i) => {
        const Icon = icons[i + 1];
        return (
          <button key={key} onClick={() => open(key)}>
            <Icon />
            <span>
              {["Check a merchant", "Connect a bank", "Sync devices"][i]}
            </span>
            <ArrowRight />
          </button>
        );
      })}
    </div>
  );
}
function stamp(n: number | string) {
  return new Date(n).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
function useTask() {
  const [busy, B] = useState(false),
    [message, M] = useState("");
  async function run(f: () => Promise<string>) {
    if (busy) return;
    B(true);
    M("");
    try {
      M(await f());
    } catch (e) {
      M(e instanceof Error ? e.message : "Could not complete this action.");
    } finally {
      B(false);
    }
  }
  return {
    busy,
    run,
    M,
    notice: (
      <div role="status">
        {busy ? (
          <p className="notice">Checking…</p>
        ) : message ? (
          <p className="notice">{message}</p>
        ) : null}
      </div>
    ),
  };
}
function Merchant() {
  const [kind, K] = useState("hotel"),
    [q, Q] = useState(""),
    [data, D] = useState<Listing>(),
    [channel, C] = useState("Unknown");
  const { busy, run, notice, M } = useTask();
  const normalize = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const query = normalize(q);
  const matches = data?.entries.filter((x) =>
    normalize(x.name).includes(query),
  );
  const exact = matches?.filter((x) => normalize(x.name) === query);
  return (
    <div className="grid cloudgrid">
      <section className="panel">
        <div className="eyebrow">Live program lists</div>
        <h2>Is it on the list?</h2>
        <p>
          Check the current published list before booking a resort or visiting a
          dining partner. Your search text stays in this tab.
        </p>
        <label>
          Benefit program
          <select
            value={kind}
            disabled={busy}
            onChange={(e) => {
              K(e.target.value);
              D(undefined);
              Q("");
              M("");
            }}
          >
            <option value="hotel">Hilton Aspire · Resort credit</option>
            <option value="dining">Amex Gold · Dining credit</option>
          </select>
        </label>
        <label>
          Property or partner
          <input
            type="search"
            value={q}
            placeholder={
              kind === "hotel" ? "Try Conrad Orlando" : "Try Five Guys"
            }
            onChange={(e) => Q(e.target.value)}
            maxLength={130}
          />
        </label>
        <label>
          How will you pay?
          <select value={channel} onChange={(e) => C(e.target.value)}>
            <option>Unknown</option>
            <option>Direct</option>
            <option>Third party</option>
          </select>
        </label>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              D(undefined);
              D(await api<Listing>("directory", { kind }));
              return "";
            })
          }
        >
          <RefreshCw />
          Check live list
        </button>
        {notice}
        <small>
          Requests only the program list. Results can be cached for 15 minutes.
        </small>
      </section>
      <section className="panel">
        <div className="eyebrow">Verification result</div>
        {!data ? (
          <>
            <h2>Check the exact name</h2>
            <p>
              A matching hotel brand does not establish participation. A listed
              dining partner can have excluded locations.
            </p>
          </>
        ) : (
          <>
            <h2>
              {!query
                ? "Choose a listing"
                : exact?.length === 1
                  ? "Exact listing found"
                  : matches?.length
                    ? "Confirm the exact listing"
                    : "No listing found"}
            </h2>
            <p>
              {data.entries.length} listed{" "}
              {kind === "hotel" ? "properties" : "partners"} ·{" "}
              {stamp(data.checked)} ·{" "}
              <a href={data.source} target="_blank" rel="noreferrer">
                {kind === "hotel" ? "Hilton" : "American Express"} ↗
              </a>
            </p>
            <p className="callout">
              {channel === "Third party"
                ? "An intermediary can change the billing merchant. Check with the issuer before paying. "
                : kind === "hotel"
                  ? "Check direct resort billing, rate exclusions and remaining allowance. "
                  : "Confirm enrollment, branch participation and payment method. "}
              Only the issuer can confirm the credit. No result means
              eligibility is unknown.
            </p>
            {exact?.length === 1 ? (
              <a href={exact[0].url} rel="noreferrer" target="_blank">
                <ShieldCheck /> {exact[0].name} ↗
              </a>
            ) : (
              matches?.slice(0, 10).map((x) => (
                <button
                  className="row"
                  key={x.name + x.url}
                  onClick={() => Q(x.name)}
                >
                  {x.name}
                  <ArrowRight />
                </button>
              ))
            )}
            {(matches?.length || 0) > 10 && (
              <small>
                Showing the first 10. Type more of the name to narrow your
                search.
              </small>
            )}
          </>
        )}
      </section>
    </div>
  );
}
type Common = {
  w: Wallet;
  session?: Session;
  set: (s?: Session) => void;
  open: (t: Tab) => void;
  enter: (w: Wallet) => void;
  commit: (w: Wallet, text: string) => void;
  activity: () => void;
};
function Plans({ session, set, open, w }: Common) {
  const [key, K] = useState(""),
    [newKey, N] = useState(""),
    [confirm, F] = useState(false);
  const { busy, run, notice } = useTask();
  async function connect(create: boolean) {
    const k = create ? newKey : key.trim();
    const auth = await authFor(k);
    const info = await api<Profile>(create ? "create" : "info", {
      auth,
      consent: create && confirm,
    });
    set({ key: k, auth, info, base: info.revision ? undefined : "" });
    N("");
    K("");
    open("sync");
    return "";
  }
  return (
    <>
      <div className="grid cloudgrid">
        <section className="panel">
          <div className="eyebrow">Free · No sign-in</div>
          <h2>$0</h2>
          <p>
            Keep your wallet in this tab and take an encrypted backup whenever
            you like.
          </p>
          <ul>
            <li>Wallet, CSVs and all 10 decision tools</li>
            <li>Live partner and resort lookups</li>
            <li>Document review, alerts and recovery tracking</li>
          </ul>
          <button onClick={() => open("verify")}>
            Verify a merchant <ArrowRight />
          </button>
        </section>
        <section className="panel pro">
          <div className="eyebrow">CardGuard Pro · 30-day preview</div>
          <h2>$0 today</h2>
          <p>
            Pro is free for 30 days. Planned price $49/year. No payment details,
            no automatic renewal and no charges.
          </p>
          <ul>
            <li>Read-only SimpleFIN bank connection</li>
            <li>Daily checks and suggestions you approve</li>
            <li>Encrypted cloud sync across your devices</li>
            <li>Family planner included during preview</li>
          </ul>
          {session ? (
            <button onClick={() => open("sync")}>
              Manage access <ArrowRight />
            </button>
          ) : (
            !newKey && (
              <button
                disabled={w.demo || busy}
                onClick={() => {
                  N(makeKey());
                  F(false);
                }}
              >
                Start Pro preview <ArrowRight />
              </button>
            )
          )}
        </section>
      </div>
      {w.demo ? (
        <p className="notice">
          Exit the example to start a personal session. The live bank demo is
          separate.
        </p>
      ) : (
        !session && (
          <section className="panel section">
            {newKey ? (
              <>
                <h2>Save your private key</h2>
                <p>
                  Save this key in your password manager. Anyone with it can
                  access your sync and bank connection. We cannot recover lost
                  keys. Never share it or put it in a chat.
                </p>
                <label>
                  New private sync key
                  <input
                    autoComplete="off"
                    readOnly
                    value={newKey}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(e) => F(e.target.checked)}
                  />{" "}
                  I saved this key and agree to create a private cloud record
                  for the preview. Uploads and bank linking are separate
                  choices.
                </label>
                <div className="line">
                  <button
                    className="primary"
                    disabled={busy || !confirm}
                    onClick={() => run(() => connect(true))}
                  >
                    Activate preview
                  </button>
                  <button disabled={busy} onClick={() => N("")}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>Use another device</h2>
                <p>
                  Unlock an existing connection. Your current wallet stays here
                  until you choose to sync.
                </p>
                <div className="line">
                  <label>
                    Private sync key
                    <input
                      type="password"
                      value={key}
                      autoComplete="off"
                      maxLength={90}
                      onChange={(e) => K(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={!key || busy}
                    onClick={() => run(() => connect(false))}
                  >
                    <KeyRound />
                    Unlock
                  </button>
                </div>
              </>
            )}
            {notice}
            <small>
              After Pro ends you can still download or delete your cloud
              snapshot. Your record remains until deleted. SimpleFIN is an
              independent provider and may charge its own fee.
            </small>
          </section>
        )
      )}
      <Billing session={session} set={set} />
    </>
  );
}
function CloudSync({ session: s, set, open, w, enter }: Common) {
  const [incoming, I] = useState<Wallet>(),
    [confirm, F] = useState(""),
    [agree, A] = useState(false);
  const { busy, run, notice, M } = useTask();
  if (!s)
    return (
      <section className="panel">
        <h2>Sync an encrypted wallet</h2>
        <p>
          Unlock the same private key on both devices. Choose when to send or
          load a snapshot. Nothing syncs in the background.
        </p>
        <button className="primary" onClick={() => open("plans")}>
          View plans and unlock
        </button>
      </section>
    );
  const { info, auth } = s;
  return (
    <div className="grid cloudgrid">
      <section className="panel">
        <div className="eyebrow">Encrypted cloud sync</div>
        <h2>
          {info.updated
            ? "Last saved " + stamp(info.updated)
            : "No snapshot yet"}
        </h2>
        <p>
          Local wallet · {w.accounts.length}{" "}
          {w.accounts.length === 1 ? "card" : "cards"} · {w.events.length}{" "}
          entries · {w.scenarios?.length || 0} saved cases. Save a file backup
          before switching devices.
        </p>
        {info.revision && (
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { blob, ...meta } = await api<Profile & { blob: string }>(
                  "pull",
                  { auth },
                );
                const next = await unpack(blob, s.key);
                I(next);
                set({ ...s, info: meta });
                return "Snapshot verified. Your local data has not changed.";
              })
            }
          >
            <Download />
            Load preview
          </button>
        )}
        {incoming ? (
          <>
            <p>
              Cloud copy from {incoming.asOf} · {incoming.accounts.length} cards
              · {incoming.events.length} entries ·{" "}
              {incoming.scenarios?.length || 0} cases.
            </p>
            <div className="line">
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  enter(incoming);
                  set({ ...s, base: info.revision });
                  I(undefined);
                  M("Loaded. Save again after editing.");
                }}
              >
                Replace local wallet
              </button>
              <button onClick={() => I(undefined)}>Cancel</button>
            </div>
          </>
        ) : (
          info.tier === "Pro" &&
          (s.base === undefined || s.base !== info.revision ? (
            <p>
              Load the current snapshot before saving changes from this device.
              Snapshots do not merge.
            </p>
          ) : (
            <>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => A(e.target.checked)}
                />{" "}
                Upload my full wallet, including aliases, cases and activity,
                encrypted in this browser. Replace the previous cloud copy.
              </label>
              <button
                className="primary"
                disabled={busy || !agree || w.demo}
                onClick={() =>
                  run(async () => {
                    const meta = await api<Profile>("upload", {
                      auth,
                      revision: s.base,
                      blob: await pack(w, s.key),
                    });
                    set({ ...s, info: meta, base: meta.revision });
                    A(false);
                    return "Encrypted snapshot saved.";
                  })
                }
              >
                <Upload />
                Save to cloud
              </button>
            </>
          ))
        )}
        {notice}
        <small>
          Private Vercel storage in the US · 2.1 MB limit · No automatic
          uploads. Keep your key in a password manager.
        </small>
      </section>
      <section className="panel">
        <div className="eyebrow">Manage access</div>
        <h2>
          {info.tier === "Pro"
            ? "Pro until " + new Date(info.expires).toLocaleDateString("en-US")
            : "Free access"}
        </h2>
        <p>
          Locking ends this connection in the tab. Use Privacy to clear the
          local wallet. Ending Pro removes the bank link and keeps your current
          snapshot available for download.
        </p>
        <div className="line">
          <button
            disabled={busy}
            onClick={() => {
              set();
              open("plans");
            }}
          >
            <LockKeyhole />
            Lock
          </button>
          {info.tier === "Pro" && !info.paid && (
            <button disabled={busy} onClick={() => F("end")}>
              {info.extended ? "End Pro" : "End preview"}
            </button>
          )}
          <button disabled={busy} onClick={() => F("delete")}>
            Delete cloud data
          </button>
        </div>
        {confirm && (
          <>
            <p>
              {confirm === "end"
                ? "End Pro immediately?"
                : "Permanently remove this cloud copy, bank connection and key record?"}{" "}
              Revoke any provider grant in SimpleFIN separately. Your local
              wallet stays here.
            </p>
            <div className="line">
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await api<Profile>(confirm, {
                      auth,
                      confirm: true,
                      revision: info.revision,
                    });
                    if (confirm === "delete") {
                      set();
                      open("plans");
                    } else set({ ...s, info: r });
                    F("");
                    return "Done.";
                  })
                }
              >
                {confirm === "end" ? "Confirm end" : "Confirm deletion"}
              </button>
              <button onClick={() => F("")}>Cancel</button>
            </div>
          </>
        )}
        <small>
          Plan reference · {info.reference}
          {info.extended ? " · Extended access" : ""}
        </small>
        <small>
          Never send your sync key to anyone. Deleting the cloud record does not
          erase exported files or other open tabs.
        </small>
      </section>
    </div>
  );
}
function Bank({ session: s, set, w, open, commit, activity }: Common) {
  const [agreeDaily, allowDaily] = useState(false),
    [automatic, auto] = useState(false);
  const cases = React.useMemo(() => audit(w).list, [w]);
  const [feed, D] = useState<Feed>(),
    [code, T] = useState(""),
    [yes, Y] = useState(false),
    [account, H] = useState(w.accounts[0]?.id || ""),
    [idx, J] = useState(0),
    [holder, L] = useState(w.accounts[0]?.holders[0] || ""),
    [selected, S] = useState(new Set<string>()),
    [ask, X] = useState(false),
    [filter, Q] = useState("");
  const { run, busy, notice, M } = useTask();
  const pro = s?.info.tier === "Pro" && !w.demo,
    linked = s?.info.linked;
  function show(data?: Feed) {
    auto(false);
    D(data);
    S(new Set());
    J(0);
    Q("");
  }
  const group = feed?.accounts[idx],
    seen = new Set(w.events.map((x) => x.id)),
    card = w.accounts.find((a) => a.id === account);
  const rows =
    group?.rows.filter((t) =>
      [t.label, t.date, t.mcc]
        .join(" ")
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    ) || [];
  const importable = !!feed && !feed.demo && pro && linked && !!card;
  return (
    <>
      <div className="grid cloudgrid">
        <section className="panel">
          <div className="eyebrow">Read-only · SimpleFIN Bridge</div>
          <h2>{linked ? "Your bank is linked" : "Review bank activity"}</h2>
          {linked && s ? (
            <>
              <p>
                Fetch up to 30 days of posted USD transactions across authorized
                accounts. Data can lag. Refresh at most hourly.
              </p>
              {s.info.refreshAt > Date.now() && (
                <small>Next refresh {stamp(s.info.refreshAt)}</small>
              )}
              <div className="line">
                {!card && (
                  <p>Add your card in Wallet before fetching transactions.</p>
                )}
                {pro && (
                  <button
                    className="primary"
                    disabled={busy || !card}
                    onClick={() =>
                      run(async () => {
                        const r = await api<{ status: Profile; feed: Feed }>(
                          "feed",
                          { auth: s.auth },
                        );
                        set({ ...s, info: r.status });
                        show(r.feed);
                        return "Review the posted activity below.";
                      })
                    }
                  >
                    <RefreshCw />
                    Fetch transactions
                  </button>
                )}
                <button disabled={busy} onClick={() => X(true)}>
                  <Unplug />
                  Disconnect
                </button>
              </div>
              {pro && (
                <div className="cg-watch">
                  <h3>Daily monitoring</h3>
                  {!s.info.watch?.available ? (
                    <p>
                      The scheduled worker is unavailable. You can still fetch
                      new entries manually.
                    </p>
                  ) : s.info.watch.enabled ? (
                    <>
                      <p>
                        {s.info.watch.checked
                          ? "Last checked " +
                            stamp(s.info.watch.checked) +
                            " · " +
                            s.info.watch.changed +
                            " new or changed entries."
                          : "First automatic check pending."}
                      </p>
                      {s.info.watch.failed && (
                        <p role="alert">
                          Last check failed. Any saved results are older. Check
                          your connection.
                        </p>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const info = await api<Profile>("info", {
                              auth: s.auth,
                            });
                            set({ ...s, info });
                            return "Updated monitor status.";
                          })
                        }
                      >
                        Refresh monitor
                      </button>
                      {s.info.watch.ready && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              const r = await api<{
                                status: Profile;
                                feed: Feed;
                              }>("watch.read", { auth: s.auth });
                              set({ ...s, info: r.status });
                              show(r.feed);
                              return "Review the last scheduled check below.";
                            })
                          }
                        >
                          Review latest check
                        </button>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const info = await api<Profile>("watch.off", {
                              auth: s.auth,
                            });
                            set({ ...s, info });
                            allowDaily(false);
                            show();
                            return "Stopped scheduled checks and removed the saved feed.";
                          })
                        }
                      >
                        Stop daily checks
                      </button>
                    </>
                  ) : (
                    <>
                      <p>
                        Check linked accounts daily around 10:15 UTC, even when
                        closed. The service needs background access. It keeps a
                        separately encrypted copy of the link and the latest 30
                        days of posted entries, including descriptions. It does
                        not change your wallet.
                      </p>
                      <label>
                        <input
                          type="checkbox"
                          checked={agreeDaily}
                          onChange={(e) => allowDaily(e.target.checked)}
                        />
                        Allow daily access and encrypted storage until stopped
                        or Pro ends
                      </label>
                      <button
                        disabled={busy || !agreeDaily}
                        onClick={() =>
                          run(async () => {
                            const info = await api<Profile>("watch.on", {
                              consent: true,
                              auth: s.auth,
                            });
                            set({ ...s, info });
                            return "Daily check enabled. Review results here after the next run.";
                          })
                        }
                      >
                        Start daily checks
                      </button>
                    </>
                  )}
                </div>
              )}
              {ask && (
                <>
                  <p>
                    Remove the stored bank link? Imported activity remains. Also
                    disable the connection at SimpleFIN.
                  </p>
                  <div className="line">
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const info = await api<Profile>("unlink", {
                            auth: s.auth,
                          });
                          set({ ...s, info });
                          show();
                          X(false);
                          return "Disconnected. Revoke provider access separately.";
                        })
                      }
                    >
                      Confirm disconnect
                    </button>
                    <button onClick={() => X(false)}>Cancel</button>
                  </div>
                </>
              )}
              <a
                href="https://bridge.simplefin.org/"
                rel="noreferrer"
                target="_blank"
              >
                Manage provider access ↗
              </a>
            </>
          ) : (
            <>
              <p>
                Choose accounts at SimpleFIN. Your bank password stays with the
                provider. CardGuard cannot make payments. Bank coverage varies
                and SimpleFIN may charge a separate fee.
              </p>
              {pro && s ? (
                <>
                  <a
                    href="https://bridge.simplefin.org/simplefin/create"
                    rel="noreferrer"
                    target="_blank"
                  >
                    Get a one-time setup token ↗
                  </a>
                  <label>
                    SimpleFIN setup token
                    <input
                      type="password"
                      maxLength={470}
                      autoComplete="off"
                      value={code}
                      onChange={(e) => T(e.target.value)}
                    />
                  </label>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={yes}
                      onChange={(e) => Y(e.target.checked)}
                    />{" "}
                    Allow this service to exchange my token and store an
                    encrypted read-only connection until disconnected. Never
                    enter a bank password.
                  </label>
                  <button
                    className="primary"
                    disabled={busy || !yes || !code.trim()}
                    onClick={() =>
                      run(async () => {
                        T("");
                        Y(false);
                        const info = await api<Profile>("link", {
                          setup: code.trim(),
                          auth: s.auth,
                          consent: true,
                        });
                        set({ ...s, info });
                        show();
                        return "Linked. Fetch only when ready.";
                      })
                    }
                  >
                    Link SimpleFIN
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => open("plans")}>
                  View Pro and unlock
                </button>
              )}
            </>
          )}
          {notice}
        </section>
        <section className="panel">
          <div className="eyebrow">No sign-in required</div>
          <h2>Try a real provider demo</h2>
          <p>
            See the live SimpleFIN response with fictional accounts. The demo
            stays separate from your wallet.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                show();
                show(await api<Feed>("demo"));
                return "Sample data only. Imports are disabled.";
              })
            }
          >
            Load bank demo <ArrowRight />
          </button>
          <small>
            On request the server processes provider data including balances and
            descriptions in memory. No balances or account numbers are saved in
            your ledger. Leaving this screen clears the preview.
          </small>
        </section>
      </div>
      {feed && (
        <section className="panel section">
          <div className="between">
            <h2>{feed.demo ? "Demo accounts" : "Review before import"}</h2>
            <button
              onClick={() => {
                show();
                M("");
              }}
            >
              Clear preview
            </button>
          </div>
          <small>
            Retrieved {stamp(feed.checked)} · UTC posting dates · {feed.skipped}{" "}
            skipped (pending, unsupported, duplicate or over limit)
          </small>
          {feed.warnings.map((s, i) => (
            <p key={i} className="notice">
              {s}
            </p>
          ))}
          {!feed.accounts.length ? (
            <p>
              No supported accounts returned. Review your selection at
              SimpleFIN.
            </p>
          ) : (
            <>
              <div className="pair">
                <label>
                  Source account
                  <select
                    value={idx}
                    onChange={(e) => {
                      J(+e.target.value);
                      S(new Set());
                      Q("");
                    }}
                  >
                    {feed.accounts.map((a, i) => (
                      <option key={i} value={i}>
                        {i + 1}. {a.label} · {a.rows.length} rows
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Filter activity
                  <input
                    type="search"
                    value={filter}
                    onChange={(e) => Q(e.target.value)}
                    placeholder="Merchant, date or category code"
                  />
                </label>
              </div>
              {!feed.demo &&
                (!card ? (
                  <p>
                    Add a destination card in Wallet before fetching your bank
                    activity.
                  </p>
                ) : (
                  <>
                    <div className="pair">
                      <label>
                        Destination card
                        <select
                          value={account}
                          onChange={(e) => {
                            H(e.target.value);
                            L(
                              w.accounts.find((a) => a.id === e.target.value)!
                                .holders[0],
                            );
                            S(new Set());
                          }}
                        >
                          {w.accounts.map((a) => (
                            <option value={a.id} key={a.id}>
                              {a.alias}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Assign to
                        <select
                          value={holder}
                          onChange={(e) => L(e.target.value)}
                        >
                          {card.holders.map((h) => (
                            <option key={h}>{h}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p>
                      Choose only rows missing from your ledger. Check previous
                      CSVs and manual entries for overlaps. Description and
                      category are preview only. Amounts are unclassified until
                      reviewed in Activity, unless you approve matching below.
                    </p>
                    <label className="matchopt">
                      <input
                        type="checkbox"
                        checked={automatic}
                        onChange={(e) => auto(e.target.checked)}
                      />
                      Apply unique benefit matches on selected rows. Confirm the
                      source card, date and label first. Ambiguous rows stay in
                      review.
                    </label>
                    <div className="line">
                      <button
                        disabled={!selected.size || busy}
                        className="primary"
                        onClick={() => {
                          try {
                            const add = bankRows(
                              w,
                              feed,
                              idx,
                              account,
                              holder,
                              selected,
                            );
                            commit(
                              {
                                ...w,
                                events: [
                                  ...w.events,
                                  ...applyMatches(
                                    w,
                                    add,
                                    feed.accounts[idx].rows,
                                    account,
                                    automatic,
                                  ),
                                ],
                              },
                              automatic
                                ? "Applied unique matches. Review the remaining entries."
                                : "Imported into review. Confirm each entry.",
                            );
                            activity();
                          } catch (e) {
                            M((e as Error).message);
                          }
                        }}
                      >
                        Import {selected.size} for review
                      </button>
                      <button onClick={() => S(new Set())}>Deselect all</button>
                    </div>
                  </>
                ))}
              <div className="bankrows">
                {!rows.length && <p>No matching posted USD activity.</p>}
                {rows.map((t) => {
                  const suggested = importable
                    ? bankMatch(w, t, account, cases)
                    : undefined;
                  const duplicate = seen.has(t.id),
                    future = t.date > w.asOf;
                  return (
                    <label className="bankrow" key={t.id}>
                      {importable && (
                        <input
                          type="checkbox"
                          disabled={duplicate || future}
                          checked={selected.has(t.id)}
                          onChange={(e) => {
                            const next = new Set(selected);
                            if (e.target.checked) next.add(t.id);
                            else next.delete(t.id);
                            S(next);
                          }}
                        />
                      )}
                      <span>
                        {t.label}
                        <small>
                          {t.date} · {transactionClass(t)}
                          {suggested
                            ? " · " +
                              suggested.case.r.title +
                              " · " +
                              suggested.type +
                              " match"
                            : ""}
                          {t.mcc ? " · MCC " + t.mcc : ""}
                          {duplicate
                            ? " · Already imported"
                            : future && !feed.demo
                              ? " · After reporting date"
                              : ""}
                        </small>
                      </span>
                      <b>
                        {t.direction === "in" ? "+" : "−"}
                        {usd(t.amount)}
                      </b>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
export function Connect(props: Common & { tab: Tab }) {
  const tab = props.tab;
  return (
    <section className="connect">
      <div className="switcher" role="group" aria-label="Connection tools">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => props.open(t)}
            >
              <Icon />
              {titles[i]}
            </button>
          );
        })}
      </div>
      {props.session && (
        <p className="eyebrow">
          <ShieldCheck /> {props.session.info.tier} · Key unlocked in this tab
        </p>
      )}
      {tab === "family" ? (
        <Family {...props} />
      ) : tab === "verify" ? (
        <>
          <Merchant />
          <Outcomes {...props} />
        </>
      ) : tab === "bank" ? (
        <Bank {...props} />
      ) : tab === "sync" ? (
        <CloudSync {...props} />
      ) : (
        <Plans {...props} />
      )}
    </section>
  );
}
