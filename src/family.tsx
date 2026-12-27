import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, RefreshCw, Users } from "lucide-react";
import { cents, usd, type Wallet } from "./engine";
import { api, type Session } from "./network";
import "./family.css";

type Role = "organizer" | "partner";
type Estimate = { shared: number; other: number };
type Board = {
  role: Role;
  mode: "paired" | "invited" | "paused";
  rev: string;
  cap: number;
  category: string;
  expires: number | null;
  stage: "open" | "reserved" | "used";
  organizer: Estimate | null;
  partner: Estimate | null;
  best: { who: Role | "neither"; total: number; gain: number } | null;
  assignee: Role;
  review: "open" | "checked";
};
type Result = (
  Board | { mode: "empty"; canInvite: boolean; detached: boolean }
) & { code?: string };
type Action = (action: string, fields?: Record<string, unknown>) => void;

export function Family({
  session,
  open,
  w,
}: {
  session?: Session;
  open: (t: "plans") => void;
  w: Wallet;
}) {
  return !session || w.demo ? (
    <section className="panel">
      <div className="eyebrow">
        <Users /> Family · Two adults
      </div>
      <h2>Share an offer, keep separate wallets</h2>
      <p>
        Compare two planned purchases and reserve one shared credit. Each adult
        uses a different private sync key. The organizer needs Family access,
        included during the preview.
      </p>
      {w.demo ? (
        <p className="notice">Exit the example before connecting.</p>
      ) : (
        <button className="primary" onClick={() => open("plans")}>
          Set up your own key <ArrowRight />
        </button>
      )}
      <small>The Household calculator stays free without an account.</small>
    </section>
  ) : (
    <FamilyBoard key={session.auth} auth={session.auth} />
  );
}

function FamilyBoard({ auth }: { auth: string }) {
  const [state, setState] = useState<Result>(),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [code, setCode] = useState(""),
    [confirm, setConfirm] = useState(false);
  const lock = useRef(false);
  const board = state?.mode === "empty" ? undefined : state;
  const call: Action = async (action, fields = {}) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const data = await api<Result>("family", {
        auth,
        action,
        rev: board?.rev,
        ...fields,
      });
      setCode((prev) => (data.mode === "invited" ? (data.code ?? prev) : ""));
      setState(data);
      setConfirm(false);
      if (data.mode === "empty" && data.detached)
        setNotice("The previous shared plan has ended.");
      else if (action === "disconnect")
        setNotice("Plan removed. The two wallets remain independent.");
      else if (action === "plan") setNotice("Your estimates are shared.");
      else if (
        action === "status" &&
        board &&
        data.mode !== "empty" &&
        data.rev !== board.rev
      )
        setNotice("A newer plan loaded. Review before saving.");
    } catch (e) {
      setNotice(
        e instanceof Error ? e.message : "Refresh to check the shared plan.",
      );
      setState(undefined);
      setCode("");
      setConfirm(false);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!board || board.mode === "paused") return;
    function sync() {
      if (document.visibilityState === "visible") call("status");
    }
    const t = window.setInterval(sync, 45000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [board?.rev, board?.mode, auth]);
  return (
    <div className="family-panel">
      <div className="between">
        <div className="eyebrow">
          <Users /> Family · Two private keys
        </div>
        {state && (
          <button onClick={() => call("status")} disabled={busy}>
            <RefreshCw /> Refresh plan
          </button>
        )}
      </div>
      <div role="status">
        {(busy || notice) && (
          <p className="notice">
            {busy ? "Checking the shared plan…" : notice}
          </p>
        )}
      </div>
      {!state && (
        <section className="panel">
          <h2>Get more from one shared credit</h2>
          <p>
            Open a two-person plan to compare your alternatives, decide who
            should use the offer and assign a follow-up. The plan refreshes
            every 45 seconds while this view is visible.
          </p>
          <button
            disabled={busy}
            className="primary"
            onClick={() => call("status")}
          >
            Open shared planner <ArrowRight />
          </button>
        </section>
      )}
      {state?.mode === "empty" && (
        <div className="grid cloudgrid">
          <section className="panel">
            <h2>Start together</h2>
            {state.canInvite ? (
              <OfferSetup busy={busy} call={call} />
            ) : (
              <p>
                To invite another adult, the organizer needs Family access. You
                can still accept an invitation.
              </p>
            )}
          </section>
          <Join busy={busy} call={call} />
        </div>
      )}
      {board && (
        <>
          {board.mode === "invited" ? (
            <section className="panel">
              <div className="eyebrow">Invite one adult</div>
              <h2>
                {board.category} · {usd(board.cap)} available
              </h2>
              {code ? (
                <>
                  <p>
                    Share this one-time invitation privately with your partner.
                    Anyone with it can claim the second place until it expires.
                    Keep your private sync key to yourself.
                  </p>
                  <label>
                    Single-use invitation
                    <input
                      autoComplete="off"
                      value={code}
                      readOnly
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <small>
                    This code is shown only here. Your partner enters it in
                    Connect → Family after unlocking their own key.
                  </small>
                </>
              ) : (
                <p>
                  Already shared the code? Refresh after your partner joins. If
                  the code was lost or expired, cancel the invitation and issue
                  a new one.
                </p>
              )}
              <p>
                Valid until {new Date(board.expires!).toLocaleString("en-US")}.
              </p>
            </section>
          ) : board.mode === "paused" ? (
            <section className="panel">
              <h2>Sharing paused</h2>
              <p>
                Family access on the organizer’s account is inactive. You can
                end this plan now.
              </p>
            </section>
          ) : (
            <Shared board={board} busy={busy} call={call} key={board.rev} />
          )}
          <section className="panel section">
            <h3>Sharing controls</h3>
            <p>
              Only the offer category, limit, two estimates per person,
              reservation and follow-up status are shared. CardGuard stores
              these fields in its private service, separately from the encrypted
              wallet contents. Both adults see the same plan. Ending it removes
              this board for both adults. Copies already viewed cannot be
              recalled.
            </p>
            {confirm ? (
              <div className="line">
                <button
                  disabled={busy}
                  onClick={() => call("disconnect", { confirm: true })}
                >
                  Confirm removal
                </button>
                <button disabled={busy} onClick={() => setConfirm(false)}>
                  Keep plan
                </button>
              </div>
            ) : (
              <button disabled={busy} onClick={() => setConfirm(true)}>
                {board.mode === "invited"
                  ? "Cancel invitation"
                  : board.role === "organizer"
                    ? "Revoke sharing"
                    : "Leave family"}
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}

type Props = { busy: boolean; call: Action };
function Join({ busy, call }: Props) {
  const [code, setCode] = useState(""),
    [consent, setConsent] = useState(false);
  return (
    <section className="panel">
      <h2>Join a partner</h2>
      <p>
        Use a code from someone you trust. You can leave the plan at any time.
      </p>
      <label>
        Invitation code
        <input
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={120}
          placeholder="join.…"
        />
      </label>
      <label className="tick">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        I agree to share the offer plan and any estimates I submit with one
        adult. My wallet, bank link and receipts stay private.
      </label>
      <button
        disabled={!consent || !code.trim() || busy}
        onClick={() => call("accept", { code: code.trim(), consent })}
      >
        Accept invitation
      </button>
    </section>
  );
}

function parseMoney(v: string) {
  try {
    const n = cents(v);
    return n <= 1000000 ? n : null;
  } catch {
    return null;
  }
}

function OfferSetup({
  busy,
  call,
  replace = false,
}: Props & { replace?: boolean }) {
  const [category, setCategory] = useState("Dining"),
    [value, setValue] = useState(""),
    [consent, setConsent] = useState(false);
  const cap = parseMoney(value);
  return (
    <>
      <p>
        Choose one single-use credit that both adults can legitimately use.
        Confirm eligibility with the issuer. Share the category and remaining
        credit only.
      </p>
      <div className="pair">
        <label>
          Offer category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {["Dining", "Travel", "Shopping", "Streaming", "Other"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Remaining credit ($)
          <input
            inputMode="decimal"
            maxLength={8}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="20"
          />
        </label>
      </div>
      {value && !cap && (
        <small>Enter $0.01 to $10,000 with up to two decimal places.</small>
      )}
      <label className="tick">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        {replace
          ? "Replace this shared plan, including both estimates and the follow-up."
          : "I agree to share this plan and submitted estimates with one adult. My wallet stays private."}
      </label>
      <button
        className="primary"
        disabled={busy || !cap || !consent}
        onClick={() =>
          call(replace ? "next" : "invite", {
            category,
            cap,
            consent,
            confirm: replace,
          })
        }
      >
        {replace ? "Replace shared offer" : "Create invitation"}
      </button>
    </>
  );
}

function Shared({ board: b, busy, call }: Props & { board: Board }) {
  const mine = b[b.role],
    [shared, S] = useState(mine ? String(mine.shared / 100) : ""),
    [other, O] = useState(mine ? String(mine.other / 100) : ""),
    [consent, C] = useState(false);
  const x = parseMoney(shared),
    y = parseMoney(other),
    name = (who: Role) =>
      who === b.role ? "You" : who === "organizer" ? "Organizer" : "Partner";
  const best = b.best,
    pick = best && best.who !== "neither" ? best.who : undefined;
  return (
    <>
      <div className="grid cloudgrid">
        <section className="panel">
          <div className="eyebrow">
            {b.category} · {b.role}
          </div>
          <h2>
            {usd(b.cap)} {b.stage === "open" ? "shared credit" : b.stage}
          </h2>
          <p>
            One use across both planned payments. Enter the credit each option
            would provide on your own purchase. Use zero for an unavailable
            option. Leave spending amounts and card details out.
          </p>
          {b.stage === "open" ? (
            <>
              <label>
                My credit with shared offer ($)
                <input
                  inputMode="decimal"
                  value={shared}
                  maxLength={8}
                  placeholder="20"
                  onChange={(e) => {
                    S(e.target.value);
                    C(false);
                  }}
                />
              </label>
              <label>
                My best separate credit ($)
                <input
                  inputMode="decimal"
                  value={other}
                  maxLength={8}
                  placeholder="17"
                  onChange={(e) => {
                    O(e.target.value);
                    C(false);
                  }}
                />
              </label>
              {((shared && x === null) || (other && y === null)) && (
                <small>
                  Enter $0 to $10,000 with up to two decimal places.
                </small>
              )}
              <label className="tick">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => C(e.target.checked)}
                />
                Share these two estimates with the other adult.
              </label>
              <button
                className="primary"
                disabled={busy || x === null || y === null || !consent}
                onClick={() => call("plan", { shared: x, other: y, consent })}
              >
                Share my estimates
              </button>
            </>
          ) : (
            <p className="callout">
              No additional use remains. This status records your plan only.
              Check your own statement for the actual posting.
            </p>
          )}
        </section>
        <section className="panel">
          <div className="eyebrow">Best combined estimate</div>
          <h2>{best ? usd(best.total) : "Waiting for estimates"}</h2>
          {best ? (
            <p>
              {pick
                ? pick === b.role
                  ? "Use the shared offer. The other adult uses their separate option."
                  : "Use your separate option. The other adult gets the shared offer."
                : "Keep both separate options."}{" "}
              That adds {usd(best.gain)} over using separate credits alone.
            </p>
          ) : (
            <p>
              Both adults need to submit estimates. Refresh after the other
              person saves.
            </p>
          )}
          <div className="family-figures">
            {(["organizer", "partner"] as const).map((who) => (
              <div key={who}>
                <strong>{name(who)}</strong>
                <span>
                  {b[who]
                    ? usd(Math.min(b.cap, b[who]!.shared)) +
                      " shared · " +
                      usd(b[who]!.other) +
                      " separate"
                    : "Awaiting estimates"}
                </span>
              </div>
            ))}
          </div>
          {b.stage === "open" && pick && (
            <button
              disabled={busy}
              className="primary"
              onClick={() => call("reserve")}
            >
              Reserve suggested split
            </button>
          )}
          {b.stage === "reserved" && (
            <div className="line">
              {pick === b.role && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => call("used", { confirm: true })}
                >
                  I used the offer
                </button>
              )}
              <button disabled={busy} onClick={() => call("release")}>
                Release reservation
              </button>
            </div>
          )}
          {b.stage === "used" && (
            <>
              <h3>Statement follow-up</h3>
              <p>
                {name(b.assignee)} ·{" "}
                {b.review === "open" ? "Needs review" : "Checked"}
              </p>
              <div className="line">
                <button
                  disabled={busy}
                  onClick={() =>
                    call("assign", {
                      assignee:
                        b.assignee === "organizer" ? "partner" : "organizer",
                      review: "open",
                    })
                  }
                >
                  Switch reviewer
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    call("assign", {
                      assignee: b.assignee,
                      review: b.review === "open" ? "checked" : "open",
                    })
                  }
                >
                  {b.review === "open" ? "Mark checked" : "Reopen review"}
                </button>
              </div>
            </>
          )}
          <small>
            Estimates assume each person makes one planned purchase and cannot
            combine the shared and separate offers on it. A reservation only
            coordinates this board.
          </small>
        </section>
      </div>
      {b.role === "organizer" && b.stage !== "reserved" && (
        <details className="panel section">
          <summary>Start a new shared offer</summary>
          <OfferSetup call={call} busy={busy} replace />
        </details>
      )}
    </>
  );
}
