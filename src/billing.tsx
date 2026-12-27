import React, { useState } from "react";
import { ExternalLink, RefreshCw, UsersRound } from "lucide-react";
import { api, type Profile, type Session } from "./network";
import "./billing.css";

type InvoiceProfile = Profile & {
  paid?: boolean;
  billing?: {
    enabled: boolean;
    status: string;
    plan?: "Pro" | "Family";
    until?: number;
    canceling?: boolean;
    portal?: boolean;
    blocked?: boolean;
  };
};
type Choice = "Pro" | "Family" | "Portal" | "Refresh";

export function Billing({
  session,
  set,
}: {
  session?: Session;
  set: (s?: Session) => void;
}) {
  const [busy, B] = useState(false),
    [notice, M] = useState(""),
    [agreed, A] = useState(false);
  const [link, L] = useState("");
  const info = session?.info as InvoiceProfile | undefined;
  const b = info?.billing;
  async function submit(choice: Choice) {
    if (!session || !b?.enabled || busy || (!agreed && choice !== "Refresh"))
      return;
    B(true);
    M("");
    L("");
    try {
      const action =
        choice === "Refresh"
          ? "refresh"
          : choice === "Portal"
            ? "portal"
            : "checkout";
      const data = await api<{ info?: InvoiceProfile; url?: string }>(
        "billing." + action,
        {
          auth: session.auth,
          consent: agreed,
          ...(action === "checkout" ? { plan: choice } : {}),
        },
      );
      if (data.info) set({ ...session, info: data.info });
      if (data.url) {
        const url = new URL(data.url);
        if (
          url.origin !==
          (action === "portal"
            ? "https://billing.stripe.com"
            : "https://checkout.stripe.com")
        )
          throw Error("Unexpected billing provider.");
        L(url.href);
        M(
          "Open Stripe in a separate tab. Return here and refresh your status afterward.",
        );
      } else M("Status updated.");
    } catch (e) {
      M(e instanceof Error ? e.message : "Unable to refresh subscription.");
    } finally {
      B(false);
    }
  }
  return (
    <section
      className="panel section cg-billing"
      aria-label="Annual plan comparison"
    >
      <div className="eyebrow">
        <UsersRound /> Annual plans · US dollars
      </div>
      <h2>One wallet or two?</h2>
      <div className="cg-prices">
        <div>
          <strong>Free · $0</strong>
          <p>Ten calculators, manual checks and encrypted file backups.</p>
        </div>
        <div>
          <strong>Pro · $49/year</strong>
          <p>One adult. Bank connection, monitoring and cloud backup.</p>
        </div>
        <div>
          <strong>Family · $79/year</strong>
          <p>
            Two adults. Independent keys, shared offers and spending
            coordination.
          </p>
        </div>
      </div>
      {!b?.enabled ? (
        <p className="cg-sandbox">
          {session
            ? "Checkout is disabled."
            : "Paid checkout is unavailable here."}{" "}
          These are proposed prices. The 30-day preview ends automatically and
          never charges you.
        </p>
      ) : (
        <>
          <p className="cg-sandbox">
            <strong>Stripe test mode.</strong> Use fictional details only.
            Annual subscriptions renew in the sandbox until canceled in the
            Stripe portal. No real funds move.
          </p>
          <p role="status">
            {info?.paid ? b.plan + " test subscription" : "Test subscription"} ·{" "}
            {b.canceling ? "Ending" : b.status.replaceAll("_", " ")}
            {b.until && info?.paid
              ? " · Access through " +
                new Date(b.until).toLocaleDateString("en-US")
              : ""}
          </p>
          <label className="tick">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => {
                A(e.target.checked);
                L("");
                M("");
              }}
            />{" "}
            Allow a private billing reference to be shared with Stripe for test
            checkout and plan management. Wallet and transaction details stay
            out of billing.
          </label>
          <div className="line">
            {!b.blocked &&
              (["Pro", "Family"] as const).map((p) => (
                <button
                  key={p}
                  disabled={!agreed || busy}
                  onClick={() => submit(p)}
                >
                  Test {p} checkout
                </button>
              ))}
            {b.portal && (
              <button
                disabled={!agreed || busy}
                onClick={() => submit("Portal")}
              >
                Manage test subscription
              </button>
            )}
            <button disabled={busy} onClick={() => submit("Refresh")}>
              <RefreshCw /> Refresh billing status
            </button>
          </div>
          {notice && <p role="status">{notice}</p>}
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer">
              Continue to Stripe test mode <ExternalLink />
            </a>
          )}
        </>
      )}
    </section>
  );
}
