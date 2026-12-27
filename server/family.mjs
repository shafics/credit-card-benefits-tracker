import { randomBytes, randomUUID } from "node:crypto";
import { hash, requireThat } from "./providers.mjs";

// The board lives on the organizer's row. Both adults use that row's validator
// for edits. The partner record has only a pointer and a revocable membership ID.
const expired = "Invitation unavailable. Ask the organizer for a fresh code.";
const conflict = "The shared plan changed. Refresh before editing.";
const ended = "The organizer needs active Family access to share a plan.";
const categories = ["Dining", "Travel", "Shopping", "Streaming", "Other"];

function amount(n, min = 0) {
  requireThat(
    Number.isSafeInteger(n) && n >= min && n <= 1000000,
    400,
    "Use a valid dollar amount up to $10,000.",
  );
  return n;
}

// Each adult has one planned payment. They can use either the household's
// single-use credit or a separate alternative, never both on the same payment.
export function bestSplit(board) {
  const a = board.organizer,
    b = board.partner;
  if (!a || !b) return null;
  const choices = [
    { who: "neither", total: a.other + b.other },
    { who: "organizer", total: Math.min(board.cap, a.shared) + b.other },
    { who: "partner", total: Math.min(board.cap, b.shared) + a.other },
  ];
  const winner = choices.reduce((w, c) => (c.total > w.total ? c : w));
  return { ...winner, gain: winner.total - choices[0].total };
}

function project(board, role, enabled) {
  if (!enabled) return { role, mode: "paused", rev: board.rev };
  return {
    role,
    mode: board.member ? "paired" : "invited",
    rev: board.rev,
    cap: board.cap,
    category: board.category,
    expires: board.member ? null : board.expires,
    organizer: board.organizer,
    partner: board.partner,
    stage: board.stage,
    assignee: board.assignee,
    review: board.review,
    best: bestSplit(board),
  };
}

export async function family({
  body,
  store,
  path,
  found,
  now,
  reference,
  entitlement,
  deleting = false,
}) {
  const self = found.data;
  const allowed = !!entitlement(self, reference).family;
  const empty = (detached = false) => ({
    mode: "empty",
    canInvite: allowed,
    detached,
  });
  const action = body.action;
  const consent = () =>
    requireThat(body.consent === true, 400, "Confirm what you agree to share.");
  const patch = (data) => store.write(path, data, found.etag);
  const noGroup = !self.familyBoard && !self.joined;
  if (action === "invite") {
    requireThat(allowed, 403, ended);
    requireThat(noGroup, 409, conflict);
    consent();
    requireThat(categories.includes(body.category), 400, "Choose a category.");
    const nonce = randomBytes(24).toString("hex");
    const code = "join." + path.slice("wallets/".length, -5) + "." + nonce;
    const b = {
      rev: randomUUID(),
      ownerRef: reference,
      digest: hash(code),
      expires: now + 86400000,
      stage: "open",
      category: body.category,
      cap: amount(body.cap, 1),
      organizer: null,
      partner: null,
      assignee: "organizer",
      review: "open",
    };
    await patch({ ...self, familyBoard: b });
    return { ...project(b, "organizer", true), code };
  }
  if (action === "accept") {
    consent();
    const match =
      typeof body.code === "string" &&
      /^join\.([0-9a-f]{64})\.[0-9a-f]{48}$/.exec(body.code);
    requireThat(match && noGroup, 409, expired);
    const host = "wallets/" + match[1] + ".json";
    requireThat(host !== path, 409, expired);
    const owner = await store.read(host),
      b = owner?.data.familyBoard;
    requireThat(
      b &&
        !b.member &&
        b.expires > now &&
        b.digest === hash(body.code) &&
        entitlement(owner.data, b.ownerRef).family,
      409,
      expired,
    );
    const member = randomUUID();
    // Reserve the guest row first to prevent concurrently joining two groups.
    // A failed owner write leaves a harmless orphan, cleared on the guest's next status check.
    await patch({ ...self, joined: { host, member } });
    b.member = member;
    delete b.digest;
    b.rev = randomUUID();
    await store.write(host, owner.data, owner.etag);
    return project(b, "partner", true);
  }
  const joined = self.joined,
    role = joined ? "partner" : "organizer";
  const target = joined?.host ?? path,
    owner = joined ? await store.read(target) : found;
  const b = owner?.data.familyBoard;
  const disconnect = action === "disconnect";
  if (disconnect)
    requireThat(body.confirm === true, 400, "Confirm ending the shared plan.");
  if (!b || (joined && (!b.member || b.member !== joined.member))) {
    if (joined && !deleting && (action === "status" || disconnect)) {
      const clean = { ...self };
      delete clean.joined;
      await patch(clean);
    }
    requireThat(action === "status" || disconnect, 409, conflict);
    return empty(!!joined);
  }
  const enabled = !!entitlement(owner.data, b.ownerRef).family;
  if (action === "status") return project(b, role, enabled);
  requireThat(deleting || body.rev === b.rev, 409, conflict);
  if (disconnect) {
    const clean = { ...owner.data };
    delete clean.familyBoard;
    await store.write(target, clean, owner.etag);
    if (joined && !deleting) {
      const guest = { ...self };
      delete guest.joined;
      await patch(guest);
    }
    return empty();
  }
  requireThat(enabled, 403, ended);
  requireThat(b.member, 409, "Wait for your partner to join.");
  if (action === "plan") {
    requireThat(
      b.stage === "open",
      409,
      "Release the reservation before editing.",
    );
    consent();
    b[role] = { shared: amount(body.shared), other: amount(body.other) };
  } else if (action === "reserve") {
    const pick = bestSplit(b);
    requireThat(
      b.stage === "open" && pick && pick.who !== "neither",
      409,
      "Use both estimates to find an eligible purchase first.",
    );
    b.stage = "reserved";
    b.assignee = pick.who;
  } else if (action === "release") {
    requireThat(b.stage === "reserved", 409, conflict);
    b.stage = "open";
  } else if (action === "used") {
    requireThat(
      b.stage === "reserved" &&
        bestSplit(b)?.who === role &&
        body.confirm === true,
      409,
      "Only the selected adult can mark this offer used.",
    );
    b.stage = "used";
    b.review = "open";
  } else if (action === "assign") {
    requireThat(
      b.stage === "used" &&
        ["organizer", "partner"].includes(body.assignee) &&
        ["open", "checked"].includes(body.review),
      400,
      "Check the follow-up details.",
    );
    b.assignee = body.assignee;
    b.review = body.review;
  } else if (action === "next") {
    requireThat(
      role === "organizer" &&
        body.confirm === true &&
        categories.includes(body.category) &&
        b.stage !== "reserved",
      409,
      "The organizer can reset an unreserved plan.",
    );
    Object.assign(b, {
      cap: amount(body.cap, 1),
      category: body.category,
      stage: "open",
      assignee: "organizer",
      review: "open",
      organizer: null,
      partner: null,
    });
  } else requireThat(false, 400, "Unknown family action.");
  b.rev = randomUUID();
  await store.write(target, owner.data, owner.etag);
  return project(b, role, true);
}
