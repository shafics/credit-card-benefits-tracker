import { seal, openVault } from "./backup";
import type { Wallet, Entry } from "./engine";
export type Profile = {
  tier: "Free" | "Pro";
  family?: boolean;
  paid?: boolean;
  watch?: {
    available: boolean;
    enabled: boolean;
    ready: boolean;
    checked: number;
    failed: boolean;
    total: number;
    changed: number;
  };
  reference: string;
  extended: boolean;
  expires: number;
  linked: boolean;
  refreshAt: number;
  updated: number;
  revision: string;
};
export type Session = {
  key: string;
  auth: string;
  info: Profile;
  base?: string;
};
export type Transaction = {
  id: string;
  amount: number;
  date: string;
  direction: "in" | "out";
  mcc?: string;
  label: string;
};
export type Feed = {
  demo: boolean;
  checked: string;
  skipped: number;
  warnings: string[];
  accounts: { label: string; rows: Transaction[] }[];
};
export type Listing = {
  source: string;
  checked: string;
  kind: string;
  entries: { name: string; url: string }[];
};
export function makeKey() {
  return (
    "cg1-" +
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
export async function authFor(key: string) {
  if (!/^cg1-[0-9a-f]{64}$/.test(key))
    throw Error("Enter the entire private sync key.");
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("cg1:authorization:" + key),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function pack(wallet: Wallet, key: string) {
  const data = await seal(wallet, key);
  if (data.size > 2100000)
    throw Error("Cloud limit is 2.1 MB. Use an encrypted file backup instead.");
  const bytes = new Uint8Array(await data.arrayBuffer());
  let out = "";
  for (let i = 0; i < bytes.length; i += 16384)
    out += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(out);
}
export async function unpack(data: string, key: string) {
  try {
    return await openVault(
      new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
      key,
    );
  } catch {
    throw Error(
      "Unable to verify the encrypted wallet. This tab is unchanged.",
    );
  }
}
export async function api<T>(
  op: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  let res;
  try {
    res = await fetch("/skills/cards/api", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op, ...args }),
      signal: AbortSignal.timeout(32000),
    });
  } catch {
    throw Error(
      "Could not reach the service. Check your connection. If saving, check the cloud before retrying.",
    );
  }
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error(
      "Live services need the hosted CardGuard app. Local tools remain available.",
    );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      data.error || "Service unavailable. Your local wallet is unchanged.",
    );
  return data as T;
}
export function bankRows(
  w: Wallet,
  feed: Feed,
  index: number,
  account: string,
  holder: string,
  selected: Set<string>,
) {
  if (feed.demo || w.demo)
    throw Error("Demo transactions cannot enter a personal wallet.");
  const a = w.accounts.find((a) => a.id === account);
  if (!a || !a.holders.includes(holder))
    throw Error("Choose your destination card and holder.");
  const existing = new Set(w.events.map((e) => e.id));
  const rows: Entry[] = [];
  for (const t of feed.accounts[index].rows) {
    if (!selected.has(t.id) || existing.has(t.id) || t.date > w.asOf) continue;
    existing.add(t.id);
    rows.push({
      id: t.id,
      date: t.date,
      amount: t.amount,
      direction: t.direction,
      account: a.id,
      holder,
      source: "statement",
      type: "review",
    });
  }
  if (!rows.length || w.events.length + rows.length > 20000)
    throw Error("Choose new rows and stay under 20,000 entries.");
  return rows;
}
