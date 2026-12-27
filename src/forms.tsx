import React, { useState, useRef, useEffect } from "react";
import {
  type Wallet,
  type Entry,
  type Account,
  type Rule,
  products,
  rules,
  cents,
  usd,
  periods,
  kinds,
  types,
  isCash,
  localDay,
  limit,
  plus,
} from "./engine";
import { fields, rows, type Mapping } from "./io";
import { seal, openVault } from "./backup";
export const id = () => crypto.randomUUID();
export const save = (data: string | Blob, filename: string) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    typeof data === "string" ? new Blob([data], { type: "text/plain" }) : data,
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
export type Props = {
  w: Wallet;
  commit: (next: Wallet, msg: string) => void;
  fail: (s: string) => void;
};
export function Form({
  apply,
  children,
  submit = "Save",
}: {
  apply: (v: Record<string, string>) => void;
  children: React.ReactNode;
  submit?: string;
}) {
  const [err, setErr] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErr("");
        try {
          apply(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          );
        } catch (ex) {
          setErr(
            ex instanceof Error && ex.message.length < 140
              ? ex.message
              : "Check values. Use nicknames, no card or account numbers.",
          );
        }
      }}
    >
      {children}
      {err && <p role="alert">{err}</p>}
      <button className="primary">{submit}</button>
    </form>
  );
}
export const Field = ({
  label,
  k,
  d = "",
  type = "text",
  req = false,
  hint = "",
}: {
  label: string;
  k: string;
  d?: string | number;
  type?: string;
  req?: boolean;
  hint?: string;
}) => (
  <label>
    {label}
    <input
      autoComplete="off"
      type={type}
      name={k}
      placeholder={hint}
      required={req}
      maxLength={70}
      defaultValue={d}
    />
  </label>
);
export function Select({
  label,
  k,
  items,
  d,
  on,
}: {
  label: string;
  k: string;
  items: (string | [string, string])[];
  d?: string;
  on?: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select name={k} defaultValue={d} onChange={(e) => on?.(e.target.value)}>
        {items.map((t) => {
          let [v, l] = typeof t === "string" ? [t, t] : t;
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function CardForm({
  w,
  commit,
  a,
  after = false,
}: Props & { a?: Account; after?: boolean }) {
  const [product, choose] = useState(a?.product || products[0]);
  const p = product === "Custom card";
  return (
    <Form
      submit={
        a ? "Update account" : after ? "Continue to import" : "Add to wallet"
      }
      apply={(v) => {
        let name = p ? v.custom : product,
          holders = v.holders.split(",").map((s) => s.trim());
        if (new Set(holders).size !== holders.length)
          throw Error("Use distinct nicknames.");
        let acc: Account = {
          id: a?.id || id(),
          product: name,
          alias: v.alias || name,
          holders,
          anchor: v.anchor || undefined,
          from: v.from || undefined,
          to: v.to || undefined,
          rules: a?.rules || rules.filter((r) => r.product === product),
        };
        if (w.accounts.some((b) => b.alias === acc.alias && b.id !== acc.id))
          throw Error("Choose a unique nickname for each account.");
        const fee: Entry[] = v.fee
          ? [
              {
                id: id(),
                type: "fee",
                date: v.date,
                holder: holders[0],
                account: acc.id,
                amount: cents(v.fee),
                source: "manual",
              },
            ]
          : [];
        commit(
          {
            ...w,
            accounts: a
              ? w.accounts.map((b) => (b.id === a.id ? acc : b))
              : [...w.accounts, acc],
            events: [...w.events, ...fee],
          },
          a ? "Account updated" : "Account added",
        );
      }}
    >
      {!a && (
        <>
          <Select
            label="US card product"
            k="product"
            items={[...products, "Custom card"]}
            on={choose}
          />
          {p ? (
            <Field label="Product name" k="custom" req />
          ) : (
            <p>
              {rules
                .filter((r) => r.product === product)
                .map((x) => x.title)
                .join(" · ")}
            </p>
          )}
        </>
      )}
      <Field
        k="alias"
        label="Account nickname"
        hint="e.g. Family card"
        d={a?.alias}
      />
      <Field
        k="holders"
        label="Cardholders sharing this account"
        hint="Alex, Sam"
        req
        d={a?.holders.join(", ") || "Me"}
      />
      <small>
        Separate aliases with commas. Use a separate account for each
        independent allowance. Never enter card numbers.
      </small>
      <Field
        k="anchor"
        label="Confirmed annual reset date, if known"
        d={a?.anchor}
        type="date"
      />
      {!a && (
        <div className="pair">
          <Field k="fee" label="Fee already paid ($)" hint="Optional" />
          <Field k="date" label="Fee posted" d={w.asOf} type="date" />
        </div>
      )}
      <b>Verified statement coverage</b>
      <small>
        Only mark dates checked for purchases, credits and reversals without
        gaps. Leave blank if unsure.
      </small>
      <div className="pair">
        <Field k="from" label="From" type="date" d={a?.from} />
        <Field k="to" label="Through" type="date" d={a?.to} />
      </div>
    </Form>
  );
}
export function BenefitForm({
  w,
  commit,
  a,
  r,
}: Props & { a: Account; r?: Rule }) {
  return (
    <Form
      apply={(v) => {
        const d = Number(v.days) || 0;
        const n: Rule = {
          id: r?.id || id(),
          title: r?.title || v.title,
          product: a.product,
          kind: r?.kind || (v.kind as Rule["kind"]),
          cap: r?.url ? r.cap : cents(v.cap || "0"),
          period: r?.period || (v.period as Rule["period"]),
          note:
            r?.note ||
            "User-defined. Verify the dates, eligibility and applicable fees.",
          checked: w.asOf,
          url: "",
          version: 1,
          ...r,
          active: v.active || undefined,
          days: d,
          ...(!r?.url
            ? {
                threshold: v.threshold ? cents(v.threshold) : undefined,
                thresholdMode: v.thresholdMode as Rule["thresholdMode"],
                lagAnchor: v.lagAnchor as Rule["lagAnchor"],
              }
            : {}),
          start: v.start || undefined,
          until: v.until || undefined,
          length: v.length ? Number(v.length) : undefined,
          owner: v.owner || undefined,
        };
        if (r && !r.url) n.cap = cents(v.cap || "0");
        commit(
          {
            ...w,
            accounts: w.accounts.map((b) =>
              b.id === a.id
                ? {
                    ...a,
                    rules: r
                      ? a.rules.map((x) => (x.id === r.id ? n : x))
                      : [...a.rules, n],
                  }
                : b,
            ),
          },
          "Benefit updated",
        );
      }}
    >
      {!r && (
        <>
          <Field k="title" label="Benefit name" req />
          <Select k="kind" items={[...kinds]} label="Benefit type" />
          <Select k="period" items={[...periods]} label="Reset period" />
        </>
      )}
      {r && <p>{r.note}</p>}
      {!r?.url && (
        <>
          <Field
            k="cap"
            label="Maximum monetary value ($)"
            d={r ? r.cap / 100 : ""}
          />
          <Field
            k="threshold"
            label="Minimum qualifying spend ($)"
            hint="Optional for cash credits"
            d={r?.threshold ? r.threshold / 100 : ""}
          />
          <Select
            k="thresholdMode"
            label="Spend requirement"
            items={[
              ["combined", "Combined in one purchase group"],
              ["single", "One qualifying charge"],
            ]}
            d={r?.thresholdMode}
          />
          <Select
            k="lagAnchor"
            label="Start counting the posting window from"
            items={[
              ["purchase", "Last purchase in the group"],
              ["expiry", "Offer expiry (last usable date)"],
            ]}
            d={r?.lagAnchor}
          />
          <small>
            Use the same group name for split purchases. Leave the window blank
            when unknown.
          </small>
        </>
      )}
      <Select
        label="Allowance shared by"
        k="owner"
        items={[["", "Whole account"], ...a.holders]}
        d={r?.owner}
      />
      <Field
        k="active"
        label="Enrolled or activated on"
        type="date"
        d={r?.active}
      />
      <Field
        k="days"
        label="Issuer posting window in calendar days"
        hint="Unknown"
        d={r?.days || ""}
      />
      <small>
        Use the issuer’s confirmed dates. For a custom or statement period set
        both boundaries. For a rolling cycle set its start and length.
      </small>
      <div className="pair">
        <Field k="start" label="Starts" type="date" d={r?.start} />
        <Field k="until" label="Last usable date" type="date" d={r?.until} />
      </div>
      <Field
        k="length"
        label="Cycle length in days, if rolling"
        d={r?.length}
      />
    </Form>
  );
}
export function EntryForm({
  w,
  commit,
  old,
  init,
  split,
}: Props & { old?: Entry; init?: Partial<Entry>; split?: boolean }) {
  const e = old || init;
  const [aid, change] = useState(e?.account || w.accounts[0].id),
    a = w.accounts.find((b) => b.id === aid)!;
  const [rid, set] = useState(e?.rule || a.rules[0]?.id || "");
  const r = a.rules.find((x) => x.id === rid);
  const [type, pick] = useState<Entry["type"]>(e?.type || "purchase");
  const tied = !["fee", "fee refund", "review", "ignored"].includes(type);
  const groups = [
    ...new Set(
      w.events
        .filter((x) => x.account === a.id && x.rule === r?.id && x.group)
        .map((x) => x.group!),
    ),
  ];
  return (
    <Form
      submit={split ? "Split entry" : old ? "Save changes" : "Record activity"}
      apply={(v) => {
        let amount = cents(v.amount);
        if (split && old && (!amount || amount >= old.amount))
          throw Error("Allocate less than the original amount.");
        if (tied && !r) throw Error("Add a benefit to this card first.");
        let n: Entry = {
          id: split ? id() : old?.id || id(),
          account: a.id,
          rule: tied ? r?.id : undefined,
          holder: v.holder,
          date: v.date,
          amount,
          type,
          source: old?.source || "manual",
          eligible: v.ok === "on",
          baseline: v.plan ? cents(v.plan) : undefined,
          group: v.group?.trim() || undefined,
        };
        if (
          old?.source === "statement" &&
          !split &&
          (old.amount !== amount ||
            old.date !== n.date ||
            old.account !== n.account)
        )
          n.source = "manual";
        let events = old
          ? w.events.map((x) =>
              x.id === old.id
                ? split
                  ? { ...x, amount: x.amount - amount }
                  : n
                : x,
            )
          : w.events;
        commit(
          { ...w, events: old && !split ? events : [...events, n] },
          split
            ? "Entry split"
            : old
              ? "Activity corrected"
              : "Activity recorded",
        );
      }}
    >
      {old?.source === "statement" && (
        <small>
          Imported row. Verify it against your statement. Changing its account,
          date or amount makes it a manual entry.
        </small>
      )}
      <Select
        label="Account"
        k="account"
        d={aid}
        items={w.accounts.map((x) => [x.id, x.alias])}
        on={(s) => {
          change(s);
          set(w.accounts.find((b) => b.id === s)?.rules[0]?.id || "");
        }}
      />
      <div className="pair">
        <Select
          label="Event"
          k="type"
          items={[...types]}
          d={type}
          on={(s) => pick(s as Entry["type"])}
        />
        <Select
          key={a.id}
          label="Holder"
          k="holder"
          items={a.holders}
          d={e?.holder}
        />
      </div>
      {tied && (
        <>
          <Select
            key={a.id}
            label="Benefit"
            k="benefit"
            items={a.rules.map((x) => [x.id, x.title])}
            d={rid}
            on={set}
          />
          <small>{r?.note}</small>
          <label>
            Purchase group
            <input
              name="group"
              list="groups"
              placeholder="e.g. Dinner"
              defaultValue={e?.group}
              required
              maxLength={70}
            />
          </label>
          <datalist id="groups">
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </datalist>
          <small>
            Reuse a group to link a charge and its credit or refund. Use a new
            group for a different purchase.{" "}
            {groups.length
              ? "Existing groups include " + groups.slice(0, 5).join(", ")
              : ""}
          </small>
        </>
      )}
      <div className="pair">
        <Field
          k="date"
          label="Applicable posted date"
          type="date"
          d={e?.date || w.asOf}
          req
        />
        <Field
          k="amount"
          label={
            split
              ? "Portion to move ($)"
              : r &&
                  ["visit", "points", "rate", "access"].includes(r.kind) &&
                  tied
                ? "Units"
                : "Amount ($)"
          }
          req
          d={split ? "" : e?.amount !== undefined ? e.amount / 100 : ""}
        />
      </div>
      {type === "purchase" && (
        <>
          <Field
            k="plan"
            label="What would you have paid instead? ($)"
            hint="Leave blank if unknown"
            d={e?.baseline === undefined ? "" : e.baseline / 100}
          />
          <small>
            Enter once for the entire group. Use 0 for an unplanned purchase.
            Enter the actual amount after any checkout discount above.
          </small>
          <label className="check">
            <input type="checkbox" name="ok" defaultChecked={e?.eligible} />I
            checked enrollment, eligibility, applicable date and terms for this
            purchase.
          </label>
        </>
      )}
      {type === "credit" && (
        <small>
          Record only a posted issuer credit. Record checkout discounts inside
          the purchase price.
        </small>
      )}
    </Form>
  );
}
export function Importer({ w, commit, fail }: Props) {
  const [aId, choose] = useState(w.accounts[0].id),
    a = w.accounts.find((x) => x.id === aId)!;
  const [source, setSource] = useState(""),
    [header, H] = useState<string[]>([]),
    [map, M] = useState<Mapping>({}),
    [busy, B] = useState(false),
    [preview, P] = useState<{ out: Entry[]; duplicates: number }>();
  const thread = useRef<Worker | null>(null);
  function cancel() {
    thread.current?.terminate();
    B(false);
  }
  useEffect(
    () => () => {
      thread.current?.terminate();
    },
    [],
  );
  return (
    <>
      <p>
        Use a USD CSV from Amex, Citi, Capital One or Chase. Check the headers
        and signs. Unclassified rows stay in review. Files stay on this device.
      </p>
      <div className="line">
        <button
          onClick={() =>
            save(
              "date,description,amount,type,rule,group,holder,planned,eligible,id\n",
              "template.csv",
            )
          }
        >
          CSV template
        </button>
        {w.demo && (
          <button onClick={() => save(csv, "activity.csv")}>Example CSV</button>
        )}
      </div>
      {preview ? (
        <>
          <b>
            {preview.out.length} new · {preview.duplicates} duplicates
          </b>
          <p>First 5 rows, descriptions hidden</p>
          {preview.out.slice(0, 5).map((e) => (
            <p key={e.id}>
              {e.date} · {e.type} · {usd(e.amount)}
            </p>
          ))}
          <p>
            Check overlapping exports. Matching IDs or identical occurrences are
            skipped. Confirm continuous coverage in Wallet after reviewing all
            rows.
          </p>
          <div className="line">
            <button onClick={() => P(undefined)}>Back</button>
            <button
              className="primary"
              onClick={() =>
                commit(
                  { ...w, events: [...w.events, ...preview.out] },
                  "Import applied",
                )
              }
            >
              Apply import
            </button>
          </div>
        </>
      ) : busy ? (
        <>
          <div role="status">Reading statement…</div>
          <button onClick={cancel}>Cancel import</button>
        </>
      ) : (
        <>
          <Select
            label="Destination"
            k="destination"
            d={aId}
            items={w.accounts.map((b) => [b.id, b.alias])}
            on={choose}
          />
          <label>
            Choose local CSV
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                let f = e.target.files?.[0];
                if (!f) return;
                setSource("");
                try {
                  if (f.size > 5000000) throw Error("Limit is 5 MB.");
                  let text = await f.text(),
                    h = rows(text.split(/\r?\n/, 1)[0] + "\n");
                  H(h.header);
                  M(h.map);
                  setSource(text);
                } catch (ex) {
                  fail((ex as Error).message);
                }
              }}
            />
          </label>
          {source && (
            <Form
              submit="Preview import"
              apply={(v) => {
                const t = (thread.current = new Worker(
                  "/skills/cards/worker.js",
                ));
                B(true);
                const stop = setTimeout(() => {
                  cancel();
                  fail("Try importing fewer rows.");
                }, 20000);
                t.onmessage = (e) => {
                  clearTimeout(stop);
                  cancel();
                  if (e.data.error) fail(e.data.error);
                  else P(e.data);
                };
                t.onerror = () => {
                  clearTimeout(stop);
                  cancel();
                  fail("Could not read this file. Check CSV format.");
                };
                t.postMessage({
                  csv: source,
                  a,
                  events: w.events,
                  map,
                  sign: v.sign,
                  format: v.format,
                });
              }}
            >
              <Select
                label="Amount convention"
                k="sign"
                items={[
                  ["typed", "Explicit event types / debit and credit"],
                  ["positive", "Positive purchases (often Amex)"],
                  ["negative", "Negative purchases (often Chase)"],
                ]}
              />
              <Select
                label="Date convention"
                k="format"
                items={[
                  ["iso", "YYYY-MM-DD"],
                  ["us", "MM/DD/YYYY or ISO"],
                  ["eu", "DD/MM/YYYY or ISO"],
                ]}
              />
              <div className="pair">
                {fields.map((k) => (
                  <Select
                    key={k}
                    label={k}
                    k={k}
                    d={map[k]}
                    items={[["", "Unmapped"], ...header]}
                    on={(s) => M({ ...map, [k]: s })}
                  />
                ))}
              </div>
            </Form>
          )}
        </>
      )}
    </>
  );
}
import csv from "../examples/activity.csv";
export function Vault({
  w,
  replace,
  fail,
}: {
  w: Wallet;
  replace: (w: Wallet) => void;
  fail: (s: string) => void;
}) {
  const pass = useRef<HTMLInputElement>(null),
    [ready, R] = useState<Wallet>();
  return (
    <>
      <p>
        Back up before closing this tab. Files use password-based AES-GCM
        encryption. There is no password recovery.
      </p>
      <label>
        Backup passphrase
        <input
          type="password"
          ref={pass}
          autoComplete="new-password"
          placeholder="At least 12 characters"
        />
      </label>
      <button
        onClick={async () => {
          try {
            save(await seal(w, pass.current!.value), "wallet.cards");
            pass.current!.value = "";
            fail("Encrypted backup prepared.");
          } catch {
            fail("Use at least 12 characters and a wallet under 12 MB.");
          }
        }}
      >
        Download encrypted backup
      </button>
      <label>
        Restore with passphrase
        <input
          type="file"
          accept=".cards"
          onChange={async (e) => {
            let f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            R(undefined);
            try {
              R(await openVault(f, pass.current!.value));
              pass.current!.value = "";
            } catch {
              fail(
                "Cannot open backup. Check passphrase and file. Your wallet is unchanged.",
              );
            }
          }}
        />
      </label>
      {ready && (
        <>
          <p>
            {ready.demo ? "Example" : "Private"} ·{" "}
            {ready.scenarios?.length || 0} saved cases · {ready.accounts.length}{" "}
            accounts · {ready.events.length} entries. Restoring replaces this
            workspace.
          </p>
          <button className="primary" onClick={() => replace(ready)}>
            Replace and restore
          </button>
        </>
      )}
    </>
  );
}
